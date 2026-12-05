import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync, spawn} from 'node:child_process';
import {createServer as createViteServer} from 'vite';

const PORT = 3000;
const BUILD_DIR = path.resolve(process.cwd(), 'linux/build');
const HOME_LINK = path.join(process.env.HOME || '/root', 'linux/build');

const TEXT_EXTENSIONS = new Set(['.txt', '.sh', '.config', '.map', '.md', '']);
const TEXT_FILENAMES = new Set(['cmdline.txt', 'setup-sd.sh', 'kernel.config', 'README.md', 'SHA256SUMS']);

function resolveSafeArtifact(name: string): string | null {
  if (!name || name.includes('/') || name.includes('\\') || name === '.' || name === '..') {
    return null;
  }
  const candidate = path.resolve(BUILD_DIR, name);
  if (!candidate.startsWith(BUILD_DIR + path.sep)) {
    return null;
  }
  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
    return null;
  }
  return candidate;
}

function getFileType(filePath: string): string {
  try {
    return execFileSync('file', ['-b', filePath], {encoding: 'utf8', timeout: 2000}).trim();
  } catch {
    return 'binary';
  }
}

function sha256File(filePath: string): string {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

async function startServer() {
  const app = express();

  app.get('/api/artifacts', (_req, res) => {
    try {
      if (!fs.existsSync(BUILD_DIR)) {
        res.status(404).json({error: 'Build directory not found'});
        return;
      }
      const entries = fs.readdirSync(BUILD_DIR).sort();
      let totalBytes = 0;
      const files = entries
        .map((name) => {
          const full = path.join(BUILD_DIR, name);
          const st = fs.statSync(full);
          if (!st.isFile()) return null;
          totalBytes += st.size;
          const ext = path.extname(name);
          const isText = TEXT_FILENAMES.has(name) || (TEXT_EXTENSIONS.has(ext) && st.size < 256 * 1024);
          return {
            name,
            size: st.size,
            mtime: st.mtime.toISOString(),
            sha256: sha256File(full),
            fileType: getFileType(full),
            previewable: isText,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const bootFiles = ['n35boot.exe', 'cmdline.txt', 'zImage', 'initrd.gz', 'rootfs.sqfs'];
      const bootBytes = files
        .filter((f) => bootFiles.includes(f.name))
        .reduce((acc, f) => acc + f.size, 0);

      res.json({
        buildDir: BUILD_DIR,
        homeBuildDir: HOME_LINK,
        totalBytes,
        bootBytes,
        budgetBytes: 256 * 1024 * 1024,
        files,
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to list artifacts'});
    }
  });

  app.get('/api/artifacts/:name/content', (req, res) => {
    const filePath = resolveSafeArtifact(req.params.name);
    if (!filePath) {
      res.status(404).json({error: 'Artifact not found'});
      return;
    }
    const st = fs.statSync(filePath);
    if (st.size > 2 * 1024 * 1024) {
      res.status(400).json({error: 'File too large for inline text preview'});
      return;
    }
    res.type('text/plain; charset=utf-8').send(fs.readFileSync(filePath, 'utf8'));
  });

  app.get('/api/artifacts/:name/download', (req, res) => {
    const filePath = resolveSafeArtifact(req.params.name);
    if (!filePath) {
      res.status(404).json({error: 'Artifact not found'});
      return;
    }
    res.download(filePath, path.basename(filePath));
  });

  app.get('/api/download-bundle', (_req, res) => {
    if (!fs.existsSync(BUILD_DIR)) {
      res.status(404).json({error: 'Build directory not found'});
      return;
    }
    res.setHeader('Content-Type', 'application/gzip');
    res.setHeader('Content-Disposition', 'attachment; filename="acer-n35-linux-build.tar.gz"');
    const tar = spawn('tar', ['-czf', '-', '-C', BUILD_DIR, '.']);
    tar.stdout.pipe(res);
    tar.stderr.on('data', (chunk) => {
      console.error('tar stderr:', chunk.toString());
    });
    tar.on('error', () => {
      if (!res.headersSent) res.status(500).end();
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Acer N35 build explorer listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error(err);
  process.exit(1);
});
