// Authoritative syntactic mount inventory. Dynamic registrations are listed separately.
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
const parse = file => ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
const entry = parse("server/app.mjs"), imports = new Map(), mounts = [];
for (const s of entry.statements) {
  if (ts.isImportDeclaration(s) && s.importClause?.name)
    imports.set(s.importClause.name.text, s.moduleSpecifier.text);
}
const walk = (node, visit) => { visit(node); ts.forEachChild(node, child => walk(child, visit)); };
walk(entry, node => {
  if (!ts.isCallExpression(node) || node.expression.getText(entry) !== "app.use") return;
  const [prefix, ...args] = node.arguments;
  if (!prefix || !ts.isStringLiteral(prefix)) return;
  for (const arg of args) {
    const module = imports.get(arg.getText(entry));
    if (!module?.startsWith("./routes/")) continue;
    mounts.push({ prefix: prefix.text, file: path.join("server", module),
      middleware: args.filter(a => a !== arg).map(a => a.getText(entry)) });
  }
});
const modules = fs.readdirSync("server/routes").filter(f => /\.(mjs|js|ts)$/.test(f));
const records = [];
for (const name of modules) {
  const file = `server/routes/${name}`, source = parse(file);
  const fileMounts = mounts.filter(m => m.file === file);
  walk(source, node => {
    if (!ts.isCallExpression(node) || !/^(router|app)\.(get|post|put|patch|delete|all)$/.test(node.expression.getText(source))) return;
    const first = node.arguments[0];
    if (!first || !ts.isStringLiteral(first)) return;
    const text = node.getText(source), method = node.expression.name.text.toUpperCase();
    const privilege = /requireAdmin|isAdmin|ADMIN_TOKEN|requireVerifiedAdministrator|role\s*[!=]=+[\s"']+admin/.test(text);
    const operation = /admin|diagnostic|export|repair|stats|statistics|maintenance|health|audit|schema|metrics/i.test(first.text);
    for (const mount of fileMounts.length ? fileMounts : [{ prefix: null, middleware: [] }]) {
      const central = mount.prefix?.startsWith("/api/admin");
      const guardedMount = mount.middleware.some(m => /requireAdmin/.test(m));
      if (!(privilege || operation || central || guardedMount)) return;
      records.push({ file, method, localPath: first.text,
        path: mount.prefix === null ? null : `${mount.prefix}${first.text === "/" ? "" : first.text}`,
        classification: mount.prefix === null ? "unmounted" : central || guardedMount || privilege
          ? "administrator" : "public-or-account-diagnostic",
        mountMiddleware: mount.middleware,
        routeMiddleware: node.arguments.slice(1).filter(a => !ts.isFunctionLike(a)).map(a => a.getText(source)),
        line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1 });
    }
  });
}
console.log(JSON.stringify({ scope: "Literal mounts in server/app.mjs and literal route declarations; public/account diagnostics explicitly distinguished; central internal credential exceptions tested separately.",
  mounts, routes: records }, null, 2));
