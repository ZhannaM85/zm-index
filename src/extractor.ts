import { extractPythonSymbols } from './extractor-python.js';
import { extractRustSymbols } from './extractor-rust.js';
import { extractCSharpSymbols } from './extractor-csharp.js';

export interface Symbol {
  name: string;
  kind: 'class' | 'function' | 'method' | 'interface' | 'type' | 'enum' | 'const' | 'struct' | 'record';
  file: string;
  line: number;
}

type SyntaxNode = {
  type: string;
  text: string;
  startPosition: { row: number };
  namedChildren: SyntaxNode[];
  childForFieldName: (name: string) => SyntaxNode | null;
};

export function extractSymbols(rootNode: SyntaxNode, filePath: string): Symbol[] {
  if (filePath.endsWith('.py')) return extractPythonSymbols(rootNode, filePath);
  if (filePath.endsWith('.rs')) return extractRustSymbols(rootNode, filePath);
  if (filePath.endsWith('.cs')) return extractCSharpSymbols(rootNode, filePath);
  const symbols: Symbol[] = [];
  if (filePath.endsWith('.go')) {
    extractGoFromNodes(rootNode.namedChildren, filePath, symbols);
  } else {
    extractFromNodes(rootNode.namedChildren, filePath, symbols);
  }
  return symbols;
}

function extractFromNodes(nodes: SyntaxNode[], filePath: string, symbols: Symbol[]): void {
  for (const node of nodes) {
    extractFromNode(node, filePath, symbols);
  }
}

function extractFromNode(node: SyntaxNode, filePath: string, symbols: Symbol[]): void {
  switch (node.type) {
    case 'class_declaration': {
      const name = node.childForFieldName('name')?.text;
      if (name) {
        symbols.push({ name, kind: 'class', file: filePath, line: node.startPosition.row + 1 });
        extractMethods(node, filePath, symbols);
      }
      break;
    }
    case 'function_declaration': {
      const name = node.childForFieldName('name')?.text;
      if (name) symbols.push({ name, kind: 'function', file: filePath, line: node.startPosition.row + 1 });
      extractNestedFunctions(node, filePath, symbols);
      break;
    }
    case 'interface_declaration': {
      const name = node.childForFieldName('name')?.text;
      if (name) symbols.push({ name, kind: 'interface', file: filePath, line: node.startPosition.row + 1 });
      extractInterfaceMembers(node, filePath, symbols);
      break;
    }
    case 'type_alias_declaration': {
      const name = node.childForFieldName('name')?.text;
      if (name) symbols.push({ name, kind: 'type', file: filePath, line: node.startPosition.row + 1 });
      // Extract members from type literal (e.g., type Dict = { key: ... })
      const typeNode = node.childForFieldName('value');
      if (typeNode?.type === 'object_type') {
        extractObjectTypeMembers(typeNode, filePath, symbols);
      }
      break;
    }
    case 'enum_declaration': {
      const name = node.childForFieldName('name')?.text;
      if (name) symbols.push({ name, kind: 'enum', file: filePath, line: node.startPosition.row + 1 });
      break;
    }
    case 'lexical_declaration': {
      extractFromLexicalDeclaration(node, filePath, symbols);
      break;
    }
    case 'export_statement': {
      // unwrap and process the exported declaration
      extractFromNodes(node.namedChildren, filePath, symbols);
      break;
    }
  }
}

function extractFromLexicalDeclaration(node: SyntaxNode, filePath: string, symbols: Symbol[]): void {
  for (const child of node.namedChildren) {
    if (child.type !== 'variable_declarator') continue;
    const name = child.childForFieldName('name')?.text;
    if (!name) continue;
    const value = child.childForFieldName('value');
    const isFunction = value?.type === 'arrow_function' || value?.type === 'function';
    symbols.push({
      name,
      kind: isFunction ? 'function' : 'const',
      file: filePath,
      line: child.startPosition.row + 1,
    });
    // Also extract object literal property keys (e.g., export const en = { about: ... })
    if (value?.type === 'object') {
      extractObjectLiteralKeys(value, filePath, symbols);
    }
    if (isFunction && value) {
      extractNestedFunctions(value, filePath, symbols);
    }
  }
}

function extractMethods(classNode: SyntaxNode, filePath: string, symbols: Symbol[]): void {
  const body = classNode.childForFieldName('body');
  if (!body) return;
  for (const child of body.namedChildren) {
    if (child.type !== 'method_definition') continue;
    const name = child.childForFieldName('name')?.text;
    if (name) symbols.push({ name, kind: 'method', file: filePath, line: child.startPosition.row + 1 });
    extractNestedFunctions(child, filePath, symbols);
  }
}

function extractNestedFunctions(node: SyntaxNode, filePath: string, symbols: Symbol[]): void {
  for (const child of node.namedChildren) {
    if (child.type === 'function_declaration') {
      const name = child.childForFieldName('name')?.text;
      if (name) {
        symbols.push({ name, kind: 'function', file: filePath, line: child.startPosition.row + 1 });
      }
    }
    extractNestedFunctions(child, filePath, symbols);
  }
}

function extractInterfaceMembers(interfaceNode: SyntaxNode, filePath: string, symbols: Symbol[]): void {
  const body = interfaceNode.childForFieldName('body');
  if (!body) return;
  extractObjectTypeMembers(body, filePath, symbols);
}

function extractObjectLiteralKeys(objectNode: SyntaxNode, filePath: string, symbols: Symbol[]): void {
  for (const child of objectNode.namedChildren) {
    if (child.type === 'pair') {
      const keyNode = child.childForFieldName('key');
      if (keyNode) {
        const name = keyNode.text;
        if (name) symbols.push({ name, kind: 'const', file: filePath, line: child.startPosition.row + 1 });
      }
      // Recurse into nested object literals (e.g. i18n dictionaries with nested sections)
      const valueNode = child.childForFieldName('value');
      if (valueNode?.type === 'object') {
        extractObjectLiteralKeys(valueNode, filePath, symbols);
      }
    } else if (child.type === 'shorthand_property_identifier') {
      const name = child.text;
      if (name) symbols.push({ name, kind: 'const', file: filePath, line: child.startPosition.row + 1 });
    }
  }
}

// Walks property_signature members of an interface_body or object_type, recursing into
// nested object types (e.g. `interface X { about: { madeBy: ... } }`) so deeply nested
// member names are indexed too.
function extractObjectTypeMembers(objectTypeNode: SyntaxNode, filePath: string, symbols: Symbol[]): void {
  for (const child of objectTypeNode.namedChildren) {
    if (child.type !== 'property_signature') continue;
    const name = child.childForFieldName('name')?.text;
    if (name) symbols.push({ name, kind: 'const', file: filePath, line: child.startPosition.row + 1 });
    const typeAnnotation = child.childForFieldName('type');
    const nestedType = typeAnnotation?.namedChildren[0];
    if (nestedType?.type === 'object_type') {
      extractObjectTypeMembers(nestedType, filePath, symbols);
    }
  }
}

function extractGoFromNodes(nodes: SyntaxNode[], filePath: string, symbols: Symbol[]): void {
  for (const node of nodes) {
    extractGoFromNode(node, filePath, symbols);
  }
}

function extractGoFromNode(node: SyntaxNode, filePath: string, symbols: Symbol[]): void {
  switch (node.type) {
    case 'function_declaration': {
      const name = node.childForFieldName('name')?.text;
      if (name) symbols.push({ name, kind: 'function', file: filePath, line: node.startPosition.row + 1 });
      break;
    }
    case 'method_declaration': {
      const name = node.childForFieldName('name')?.text;
      if (name) symbols.push({ name, kind: 'method', file: filePath, line: node.startPosition.row + 1 });
      break;
    }
    case 'type_declaration': {
      for (const spec of node.namedChildren) {
        if (spec.type !== 'type_spec') continue;
        const name = spec.childForFieldName('name')?.text;
        const typeNode = spec.childForFieldName('type');
        if (!name || !typeNode) continue;
        if (typeNode.type === 'struct_type') {
          symbols.push({ name, kind: 'struct', file: filePath, line: spec.startPosition.row + 1 });
        } else if (typeNode.type === 'interface_type') {
          symbols.push({ name, kind: 'interface', file: filePath, line: spec.startPosition.row + 1 });
        }
      }
      break;
    }
  }
}
