import { gzipSync } from 'node:zlib';
import type { ProjectRecord } from '../src/types/saas.ts';

interface TarEntry {
  name: string;
  content: string;
}

function createTarBuffer(entries: TarEntry[]): Buffer {
  const chunks: Buffer[] = [];

  for (const entry of entries) {
    const data = Buffer.from(entry.content, 'utf-8');
    const header = Buffer.alloc(512, 0);

    // Name (0..100)
    header.write(entry.name.slice(0, 99), 0, 'utf-8');
    // Mode (100..108)
    header.write('0000644\0', 100, 'utf-8');
    // UID / GID (108..124)
    header.write('0000000\0', 108, 'utf-8');
    header.write('0000000\0', 116, 'utf-8');
    // Size in octal (124..136)
    const sizeOctal = data.length.toString(8).padStart(11, '0') + '\0';
    header.write(sizeOctal, 124, 'utf-8');
    // Mtime (136..148)
    const mtime = Math.floor(Date.now() / 1000).toString(8).padStart(11, '0') + '\0';
    header.write(mtime, 136, 'utf-8');
    // Checksum placeholder spaces (148..156)
    header.write('        ', 148, 'utf-8');
    // Typeflag '0' regular file (156)
    header.write('0', 156, 'utf-8');
    // USTAR magic (257..263)
    header.write('ustar\0', 257, 'utf-8');
    header.write('00', 263, 'utf-8');

    // Calculate checksum
    let sum = 0;
    for (let i = 0; i < 512; i++) {
      sum += header[i];
    }
    const chk = sum.toString(8).padStart(6, '0') + '\0 ';
    header.write(chk, 148, 'utf-8');

    chunks.push(header);
    chunks.push(data);

    const remainder = data.length % 512;
    if (remainder !== 0) {
      chunks.push(Buffer.alloc(512 - remainder, 0));
    }
  }

  // Two 512-byte zero blocks mark EOF
  chunks.push(Buffer.alloc(1024, 0));
  return Buffer.concat(chunks);
}

export function generateProjectSourceTarGz(project: {
  projectName: string;
  appName: string;
  appDescription: string;
  websiteUrl: string;
  packageIdentifier: string;
  version: string;
  primaryColor: string;
  secondaryColor: string;
  platformSettings: ProjectRecord['platformSettings'];
}): Buffer {
  const safeSlug = project.packageIdentifier.replace(/[^a-z0-9.]/g, '');

  const capacitorConfig = JSON.stringify(
    {
      appId: project.packageIdentifier,
      appName: project.appName,
      webDir: 'www',
      server: {
        url: project.websiteUrl,
        cleartext: false,
      },
      android: {
        backgroundColor: project.primaryColor,
        allowMixedContent: false,
      },
      ios: {
        contentInset: 'automatic',
        backgroundColor: project.primaryColor,
      },
    },
    null,
    2
  );

  const rootPackageJson = JSON.stringify(
    {
      name: safeSlug,
      version: project.version,
      description: project.appDescription || `${project.appName} built with Jomach App Studio`,
      scripts: {
        'cap:sync': 'npx cap sync',
        'android:apk': 'cd android && ./gradlew assembleDebug',
        'android:aab': 'cd android && ./gradlew bundleRelease',
        'electron:win-installer': 'cd electron && npm run build:nsis',
        'electron:win-portable': 'cd electron && npm run build:portable',
      },
      dependencies: {
        '@capacitor/core': '^6.1.2',
      },
      devDependencies: {
        '@capacitor/cli': '^6.1.2',
        '@capacitor/android': '^6.1.2',
        '@capacitor/ios': '^6.1.2',
      },
    },
    null,
    2
  );

  const electronPackageJson = JSON.stringify(
    {
      name: `${safeSlug}-desktop`,
      version: project.version,
      description: project.appDescription || project.appName,
      main: 'main.js',
      scripts: {
        start: 'electron .',
        'build:nsis': 'electron-builder --win nsis',
        'build:portable': 'electron-builder --win portable',
      },
      build: {
        appId: project.packageIdentifier,
        productName: project.appName,
        directories: { output: 'dist' },
        win: {
          target: ['nsis', 'portable'],
        },
      },
      devDependencies: {
        electron: '^33.0.0',
        'electron-builder': '^25.1.8',
      },
    },
    null,
    2
  );

  const electronMainJs = `const { app, BrowserWindow, shell } = require('electron');

const TARGET_URL = ${JSON.stringify(project.websiteUrl)};

function createWindow() {
  const win = new BrowserWindow({
    width: ${project.platformSettings?.windowsWindowWidth || 1280},
    height: ${project.platformSettings?.windowsWindowHeight || 800},
    backgroundColor: ${JSON.stringify(project.primaryColor)},
    title: ${JSON.stringify(project.appName)},
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.loadURL(TARGET_URL);
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
`;

  const wwwIndexHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${project.appName.replace(/[<>&"]/g, '')}</title>
  </head>
  <body style="margin:0;background:${project.primaryColor};color:#ffffff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;">
    <p>Connecting to ${project.websiteUrl.replace(/[<>&"]/g, '')}...</p>
  </body>
</html>
`;

  const readme = `# ${project.appName} — Generated Source Scaffold

Generated by **Jomach App Studio**.

- Package ID: \`${project.packageIdentifier}\`
- Target Website: ${project.websiteUrl}
- Version: \`${project.version}\`

## Build Commands

### Android (Capacitor + Gradle)
\`\`\`bash
npm install
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug
\`\`\`

### iOS (macOS + Xcode)
\`\`\`bash
npm install
npx cap add ios
npx cap sync ios
npx cap open ios
\`\`\`

### Windows (Electron + electron-builder)
\`\`\`bash
cd electron
npm install
npm run build:nsis
npm run build:portable
\`\`\`
`;

  const tar = createTarBuffer([
    { name: 'README.md', content: readme },
    { name: 'package.json', content: rootPackageJson },
    { name: 'capacitor.config.json', content: capacitorConfig },
    { name: 'www/index.html', content: wwwIndexHtml },
    { name: 'electron/package.json', content: electronPackageJson },
    { name: 'electron/main.js', content: electronMainJs },
  ]);

  return gzipSync(tar);
}
