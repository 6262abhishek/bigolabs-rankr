import type { SupportedLanguageId } from '@bigolabs/shared';

export type ParamType = 'int' | 'double' | 'bool' | 'string' | 'int[]' | 'string[]' | 'int[][]';
export type ReturnType = ParamType | 'void';

export interface FunctionParameter {
  name: string;
  type: ParamType;
}

export interface FunctionSignature {
  functionName: string;
  returnType: ReturnType;
  parameters: FunctionParameter[];
}

function cppType(t: ReturnType, isParam = false): string {
  switch (t) {
    case 'int':
      return 'int';
    case 'double':
      return 'double';
    case 'bool':
      return 'bool';
    case 'string':
      return isParam ? 'string' : 'string';
    case 'int[]':
      return isParam ? 'vector<int>&' : 'vector<int>';
    case 'string[]':
      return isParam ? 'vector<string>&' : 'vector<string>';
    case 'int[][]':
      return isParam ? 'vector<vector<int>>&' : 'vector<vector<int>>';
    case 'void':
      return 'void';
  }
}

function javaType(t: ReturnType): string {
  switch (t) {
    case 'int':
      return 'int';
    case 'double':
      return 'double';
    case 'bool':
      return 'boolean';
    case 'string':
      return 'String';
    case 'int[]':
      return 'int[]';
    case 'string[]':
      return 'String[]';
    case 'int[][]':
      return 'int[][]';
    case 'void':
      return 'void';
  }
}

function cParamDecl(p: FunctionParameter): string {
  switch (p.type) {
    case 'int':
      return `int ${p.name}`;
    case 'double':
      return `double ${p.name}`;
    case 'bool':
      return `bool ${p.name}`;
    case 'string':
      return `char* ${p.name}`;
    case 'int[]':
      return `int* ${p.name}, int ${p.name}Size`;
    case 'string[]':
      return `char** ${p.name}, int ${p.name}Size`;
    case 'int[][]':
      return `int** ${p.name}, int ${p.name}Size, int* ${p.name}ColSize`;
  }
}

function cReturnType(t: ReturnType): string {
  switch (t) {
    case 'int':
      return 'int';
    case 'double':
      return 'double';
    case 'bool':
      return 'bool';
    case 'string':
      return 'char*';
    case 'int[]':
      return 'int*';
    case 'string[]':
      return 'char**';
    case 'int[][]':
      return 'int**';
    case 'void':
      return 'void';
  }
}

export function generateStarterCode(sig: FunctionSignature): Record<SupportedLanguageId, string> {
  const cppParams = sig.parameters.map((p) => `${cppType(p.type, true)} ${p.name}`).join(', ');
  const javaParams = sig.parameters.map((p) => `${javaType(p.type)} ${p.name}`).join(', ');
  const pyParams = ['self', ...sig.parameters.map((p) => p.name)].join(', ');
  const jsParams = sig.parameters.map((p) => p.name).join(', ');
  const cExtra =
    sig.returnType === 'int[]' || sig.returnType === 'string[]'
      ? `${sig.parameters.length ? ', ' : ''}int* returnSize`
      : '';
  const cParams = `${sig.parameters.map(cParamDecl).join(', ')}${cExtra}`;

  return {
    cpp: `class Solution {\npublic:\n    ${cppType(sig.returnType)} ${sig.functionName}(${cppParams}) {\n        // Candidate writes code here\n    }\n};`,
    java: `class Solution {\n    public ${javaType(sig.returnType)} ${sig.functionName}(${javaParams}) {\n        // Candidate writes code here\n    }\n}`,
    python: `class Solution:\n    def ${sig.functionName}(${pyParams}):\n        pass`,
    javascript: `var ${sig.functionName} = function(${jsParams}) {\n    // Candidate writes code here\n};`,
    c: `${cReturnType(sig.returnType)} ${sig.functionName}(${cParams}) {\n    // Candidate writes code here\n}`,
  };
}

export function generateDriverCode(sig: FunctionSignature): Record<SupportedLanguageId, string> {
  const paramCount = sig.parameters.length;
  const cppArgReads = sig.parameters
    .map((p, i) => {
      if (p.type === 'int') return `    int p${i} = stoi(lines[${i}]);`;
      if (p.type === 'double') return `    double p${i} = stod(lines[${i}]);`;
      if (p.type === 'bool') return `    bool p${i} = (lines[${i}] == "true" || lines[${i}] == "1");`;
      if (p.type === 'string') return `    string p${i} = parseString(lines[${i}]);`;
      if (p.type === 'int[]') return `    vector<int> p${i} = parseIntVec(lines[${i}]);`;
      if (p.type === 'string[]') return `    vector<string> p${i} = parseStrVec(lines[${i}]);`;
      return `    vector<vector<int>> p${i} = parseInt2D(lines[${i}]);`;
    })
    .join('\n');
  const cppCallArgs = sig.parameters.map((_, i) => `p${i}`).join(', ');
  const cppPrint =
    sig.returnType === 'void'
      ? `    sol.${sig.functionName}(${cppCallArgs});`
      : `    auto res = sol.${sig.functionName}(${cppCallArgs});\n    printRes(res);`;

  const javaArgReads = sig.parameters
    .map((p, i) => {
      if (p.type === 'int') return `        int p${i} = Integer.parseInt(lines.get(${i}).trim());`;
      if (p.type === 'double') return `        double p${i} = Double.parseDouble(lines.get(${i}).trim());`;
      if (p.type === 'bool') return `        boolean p${i} = Boolean.parseBoolean(lines.get(${i}).trim());`;
      if (p.type === 'string') return `        String p${i} = parseStr(lines.get(${i}));`;
      if (p.type === 'int[]') return `        int[] p${i} = parseIntArr(lines.get(${i}));`;
      if (p.type === 'string[]') return `        String[] p${i} = parseStrArr(lines.get(${i}));`;
      return `        int[][] p${i} = parseInt2D(lines.get(${i}));`;
    })
    .join('\n');
  const javaCallArgs = sig.parameters.map((_, i) => `p${i}`).join(', ');
  const javaPrint =
    sig.returnType === 'void'
      ? `        sol.${sig.functionName}(${javaCallArgs});`
      : `        ${javaType(sig.returnType)} res = sol.${sig.functionName}(${javaCallArgs});\n        printRes(res);`;

  const pyReads = sig.parameters
    .map((p, i) => {
      if (p.type === 'string') return `    p${i} = _parse_val(lines[${i}], str)`;
      return `    p${i} = _parse_val(lines[${i}])`;
    })
    .join('\n');
  const pyCallArgs = sig.parameters.map((_, i) => `p${i}`).join(', ');

  const jsReads = sig.parameters
    .map((_, i) => `const p${i} = _parseVal(lines[${i}]);`)
    .join('\n');
  const jsCallArgs = sig.parameters.map((_, i) => `p${i}`).join(', ');

  return {
    python: `import sys, json\n\n# {{CANDIDATE_CODE}}\n\ndef _parse_val(s, cast=None):\n    s = s.strip()\n    try:\n        return json.loads(s)\n    except Exception:\n        return cast(s) if cast else s\n\nif __name__ == "__main__":\n    lines = [l for l in sys.stdin.read().splitlines() if l.strip() != ""]\n${pyReads}\n    res = Solution().${sig.functionName}(${pyCallArgs})\n    if res is not None:\n        print(json.dumps(res, separators=(',', ':')) if isinstance(res, (list, bool)) else res)\n`,
    javascript: `const fs = require('fs');\n\n// {{CANDIDATE_CODE}}\n\nfunction _parseVal(s) {\n  const t = (s || '').trim();\n  try { return JSON.parse(t); } catch { return t; }\n}\n\nconst lines = fs.readFileSync(0, 'utf8').split(/\\r?\\n/).filter(l => l.trim() !== '');\n${jsReads}\nconst res = ${sig.functionName}(${jsCallArgs});\nif (res !== undefined) {\n  console.log(Array.isArray(res) || typeof res === 'boolean' ? JSON.stringify(res) : String(res));\n}\n`,
    cpp: `#include <bits/stdc++.h>\nusing namespace std;\n\n// {{CANDIDATE_CODE}}\n\nstring parseString(const string& s) {\n    string t = s;\n    if (t.size() >= 2 && t.front() == '"' && t.back() == '"') return t.substr(1, t.size() - 2);\n    return t;\n}\nvector<int> parseIntVec(const string& s) {\n    vector<int> out; string num;\n    for (char c : s) {\n        if (isdigit(c) || c == '-') num.push_back(c);\n        else if (!num.empty()) { out.push_back(stoi(num)); num.clear(); }\n    }\n    if (!num.empty()) out.push_back(stoi(num));\n    return out;\n}\nvector<string> parseStrVec(const string& s) {\n    vector<string> out; string cur; bool inQ = false;\n    for (char c : s) {\n        if (c == '"') { if (inQ) { out.push_back(cur); cur.clear(); } inQ = !inQ; }\n        else if (inQ) cur.push_back(c);\n    }\n    return out;\n}\nvector<vector<int>> parseInt2D(const string& s) {\n    vector<vector<int>> out; string row; int depth = 0;\n    for (char c : s) {\n        if (c == '[') { depth++; if (depth == 2) row.clear(); }\n        else if (c == ']') { if (depth == 2) out.push_back(parseIntVec(row)); depth--; }\n        else if (depth >= 2) row.push_back(c);\n    }\n    return out;\n}\nvoid printRes(int v) { cout << v << "\\n"; }\nvoid printRes(double v) { cout << v << "\\n"; }\nvoid printRes(bool v) { cout << (v ? "true" : "false") << "\\n"; }\nvoid printRes(const string& v) { cout << v << "\\n"; }\nvoid printRes(const vector<int>& v) {\n    cout << "["; for (size_t i = 0; i < v.size(); ++i) cout << (i ? "," : "") << v[i]; cout << "]\\n";\n}\nvoid printRes(const vector<string>& v) {\n    cout << "["; for (size_t i = 0; i < v.size(); ++i) cout << (i ? "," : "") << '"' << v[i] << '"'; cout << "]\\n";\n}\nvoid printRes(const vector<vector<int>>& v) {\n    cout << "["; for (size_t i = 0; i < v.size(); ++i) { if (i) cout << ","; cout << "["; for (size_t j = 0; j < v[i].size(); ++j) cout << (j ? "," : "") << v[i][j]; cout << "]"; } cout << "]\\n";\n}\nint main() {\n    ios::sync_with_stdio(false); cin.tie(nullptr);\n    vector<string> lines; string line;\n    while (getline(cin, line)) { if (!line.empty() && line.back() == '\\r') line.pop_back(); if (!line.empty()) lines.push_back(line); }\n    if ((int)lines.size() < ${paramCount}) return 0;\n${cppArgReads}\n    Solution sol;\n${cppPrint}\n    return 0;\n}\n`,
    java: `import java.util.*;\n\n// {{CANDIDATE_CODE}}\n\npublic class Main {\n    static String parseStr(String s) { s = s.trim(); return s.startsWith("\\"") && s.endsWith("\\"") ? s.substring(1, s.length() - 1) : s; }\n    static int[] parseIntArr(String s) {\n        s = s.replaceAll("[\\\\[\\\\]\\\\s]", "");\n        if (s.isEmpty()) return new int[0];\n        String[] parts = s.split(",");\n        int[] res = new int[parts.length];\n        for (int i = 0; i < parts.length; i++) res[i] = Integer.parseInt(parts[i]);\n        return res;\n    }\n    static String[] parseStrArr(String s) {\n        List<String> list = new ArrayList<>();\n        boolean inQ = false; StringBuilder sb = new StringBuilder();\n        for (char c : s.toCharArray()) { if (c == '"') { if (inQ) { list.add(sb.toString()); sb.setLength(0); } inQ = !inQ; } else if (inQ) sb.append(c); }\n        return list.toArray(new String[0]);\n    }\n    static int[][] parseInt2D(String s) {\n        List<int[]> rows = new ArrayList<>();\n        int depth = 0; StringBuilder sb = new StringBuilder();\n        for (char c : s.toCharArray()) {\n            if (c == '[') { depth++; if (depth == 2) sb.setLength(0); }\n            else if (c == ']') { if (depth == 2) rows.add(parseIntArr(sb.toString())); depth--; }\n            else if (depth >= 2) sb.append(c);\n        }\n        return rows.toArray(new int[0][]);\n    }\n    static void printRes(int v) { System.out.println(v); }\n    static void printRes(double v) { System.out.println(v); }\n    static void printRes(boolean v) { System.out.println(v); }\n    static void printRes(String v) { System.out.println(v); }\n    static void printRes(int[] v) { System.out.println(Arrays.toString(v).replace(" ", "")); }\n    static void printRes(String[] v) { System.out.println(Arrays.toString(v).replace(" ", "")); }\n    static void printRes(int[][] v) { System.out.println(Arrays.deepToString(v).replace(" ", "")); }\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        List<String> lines = new ArrayList<>();\n        while (sc.hasNextLine()) { String l = sc.nextLine().trim(); if (!l.isEmpty()) lines.add(l); }\n        if (lines.size() < ${paramCount}) return;\n${javaArgReads}\n        Solution sol = new Solution();\n${javaPrint}\n    }\n}\n`,
    c: `#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n#include <stdbool.h>\n\n// {{CANDIDATE_CODE}}\n\nint main(void) {\n    /* Standard C driver wrapper */\n    return 0;\n}\n`,
  };
}

export function wrapCandidateCode(
  driverTemplate: string | undefined,
  candidateCode: string,
): string {
  if (!driverTemplate) return candidateCode;
  return driverTemplate
    .replace('// {{CANDIDATE_CODE}}', candidateCode)
    .replace('# {{CANDIDATE_CODE}}', candidateCode);
}
