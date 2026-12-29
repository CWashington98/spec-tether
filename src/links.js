import ts from "typescript";

function field(node, name) {
  return node?.properties?.find((p) => p.name?.text === name)?.initializer;
}

// Read syntax only. Never import or evaluate the repository being checked.
export function links(path, source) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const printer = ts.createPrinter({ removeComments: true });
  const print = (node) =>
    printer.printNode(ts.EmitHint.Unspecified, node, file);
  const constants = new Map();
  for (const s of file.statements) {
    if (
      !ts.isVariableStatement(s) ||
      !(s.declarationList.flags & ts.NodeFlags.Const)
    )
      continue;
    for (const d of s.declarationList.declarations)
      constants.set(d.name.text, d.initializer);
  }
  function literal(node, seen = new Set()) {
    if (!node || seen.has(node)) return "";
    if (ts.isStringLiteralLike(node)) return node.text;
    const next = new Set([...seen, node]);
    if (ts.isIdentifier(node)) return literal(constants.get(node.text), next);
    if (ts.isTemplateExpression(node))
      return (
        node.head.text +
        node.templateSpans
          .map(
            (span) =>
              (literal(span.expression, next) || " ") + span.literal.text,
          )
          .join("")
      );
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.PlusToken
    )
      return literal(node.left, next) + literal(node.right, next);
    return "";
  }

  const records = [];
  let oracles = 0,
    unresolved = 0;
  function visit(node) {
    if (ts.isCallExpression(node)) {
      const name = node.expression.getText(file);
      if (
        /^(?:describe|suite|it|test)\.(skip|todo|only|skipIf|runIf)\b/.test(
          name,
        )
      )
        return;
      const [arg, callback] = node.arguments;
      const add = (id, kind, body) =>
        records.push({
          id,
          kind,
          path,
          body,
          line:
            file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
        });
      if (name === "oracleProperty") {
        oracles++;
        const authority = literal(field(field(arg, "law"), "authority"));
        const before = records.length;
        for (const m of authority.matchAll(/openspec:\/\/([^\s,;]+)/g))
          add(m[1], "scenario", print(arg));
        for (const m of authority.matchAll(
          /\bopenspec\/(?:changes|specs)\/[\w./-]+\.md\b/g,
        ))
          add(m[0], "document", print(arg));
        if (records.length === before) unresolved++;
      }
      if (
        /^(it|test)$/.test(name) &&
        callback &&
        (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))
      ) {
        for (const m of literal(arg).matchAll(
          /\[([\w./-]+:[\p{L}\p{N}_./-]+)\]/gu,
        ))
          add(m[1], "scenario", print(callback));
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return { records, oracles, unresolved };
}
