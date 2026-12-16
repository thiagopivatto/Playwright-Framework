const vscode = require('vscode');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

function findRepoRoot(start) {
  let dir = start;
  for (let i = 0; i < 12; i += 1) {
    if (fs.existsSync(path.join(dir, 'scripts', 'uqe.mjs'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return start;
}

function runUqe(root, args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(root, 'scripts', 'uqe.mjs'), ...args], {
      cwd: root,
      env: process.env,
    });
    let out = '';
    child.stdout.on('data', (d) => {
      out += d.toString();
    });
    child.stderr.on('data', (d) => {
      out += d.toString();
    });
    child.on('close', (code) => resolve({ code: code ?? 1, out }));
  });
}

function activate(context) {
  const runNl = vscode.commands.registerCommand('uqe.runNl', async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;
    const file = editor.document.uri.fsPath;
    const root = findRepoRoot(path.dirname(file));
    const channel = vscode.window.createOutputChannel('Universal QE');
    channel.show(true);
    channel.appendLine(`uqe run nl ${file}`);
    const result = await runUqe(root, ['run', 'nl', file]);
    channel.appendLine(result.out);
    channel.appendLine(`exit ${result.code}`);
  });

  const lintNl = vscode.commands.registerCommand('uqe.lintNl', async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;
    const file = editor.document.uri.fsPath;
    const root = findRepoRoot(path.dirname(file));
    const channel = vscode.window.createOutputChannel('Universal QE');
    channel.show(true);
    const result = await runUqe(root, ['lint', 'nl', file]);
    channel.appendLine(result.out);
  });

  const openTimeline = vscode.commands.registerCommand('uqe.openTimeline', async () => {
    const folders = vscode.workspace.workspaceFolders;
    const start = folders?.[0]?.uri.fsPath || process.cwd();
    const root = findRepoRoot(start);
    const timeline = path.join(root, 'projects');
    // Prefer active project's timeline via glob-ish search
    const candidates = [];
    function walk(dir, depth) {
      if (depth > 5 || !fs.existsSync(dir)) return;
      for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name);
        let st;
        try {
          st = fs.statSync(full);
        } catch {
          continue;
        }
        if (st.isDirectory()) walk(full, depth + 1);
        else if (name === 'latest.html' && full.includes(`${path.sep}timelines${path.sep}`)) {
          candidates.push(full);
        }
      }
    }
    walk(timeline, 0);
    walk(path.join(root, '.uqe'), 0);
    const file = candidates.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
    if (!file) {
      vscode.window.showWarningMessage('No NL timeline found. Run an NL test first.');
      return;
    }
    await vscode.env.openExternal(vscode.Uri.file(file));
  });

  context.subscriptions.push(runNl, lintNl, openTimeline);
}

function deactivate() {}

module.exports = { activate, deactivate };
