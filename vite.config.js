import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, relative, resolve, sep } from "node:path";
import { defineConfig, loadEnv } from "vite";

const rootDir = resolve(".");

function isInside(parent, child) {
  const rel = relative(parent, child);
  return rel && !rel.startsWith("..") && !rel.includes(`..${sep}`);
}

function contentTypeFor(filePath) {
  const types = {
    ".aac": "audio/aac",
    ".css": "text/css; charset=utf-8",
    ".flac": "audio/flac",
    ".gif": "image/gif",
    ".html": "text/html; charset=utf-8",
    ".jpeg": "image/jpeg",
    ".jpg": "image/jpeg",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".m4a": "audio/mp4",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".wav": "audio/wav",
    ".webp": "image/webp",
  };
  return types[extname(filePath).toLowerCase()] || "application/octet-stream";
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function getQuizSetsDir(mode) {
  const env = loadEnv(mode, rootDir, "");
  const value = process.env.QUIZ_SETS_DIR || env.QUIZ_SETS_DIR;
  if (!value) {
    throw new Error(
      "QUIZ_SETS_DIR is not set. Create .env from .env.example or run with QUIZ_SETS_DIR=/path/to/quiz_sets.",
    );
  }
  return resolve(value);
}

function buildQuizManifest(quizSetsDir) {
  return JSON.stringify(readJson(join(quizSetsDir, "index.json")), null, 2);
}

function serveFile(req, res, filePath) {
  const stat = statSync(filePath);
  const contentType = contentTypeFor(filePath);
  res.setHeader("Content-Type", contentType);
  res.setHeader("Accept-Ranges", "bytes");

  const range = req.headers?.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match) {
      const start = match[1] ? Number.parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(Number.parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
      if (start <= end && start < stat.size) {
        res.statusCode = 206;
        res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
        res.setHeader("Content-Length", String(end - start + 1));
        createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }
  }

  res.statusCode = 200;
  res.setHeader("Content-Length", String(stat.size));
  createReadStream(filePath).pipe(res);
}

export default defineConfig(({ mode }) => {
  const quizSetsDir = getQuizSetsDir(mode);

  return {
    server: {
      fs: {
        allow: [rootDir, quizSetsDir],
      },
    },
    plugins: [
      {
        name: "external-quiz-sets",
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if (!req.url?.startsWith("/quiz_sets/")) {
              next();
              return;
            }

            const requestPath = decodeURIComponent(
              new URL(req.url, "http://localhost").pathname,
            );
            const relativePath = normalize(requestPath.replace(/^\/quiz_sets\//, ""));
            if (!relativePath || relativePath.startsWith("..")) {
              res.statusCode = 400;
              res.end("Invalid quiz asset path.");
              return;
            }

            if (relativePath === "index.json") {
              res.statusCode = 200;
              res.setHeader("Content-Type", "application/json; charset=utf-8");
              res.end(buildQuizManifest(quizSetsDir));
              return;
            }

            const externalPath = join(quizSetsDir, relativePath);
            if (
              existsSync(externalPath) &&
              isInside(quizSetsDir, externalPath) &&
              statSync(externalPath).isFile()
            ) {
              serveFile(req, res, externalPath);
              return;
            }

            next();
          });
        },
      },
    ],
    build: {
      outDir: "dist",
      emptyOutDir: true,
    },
  };
});
