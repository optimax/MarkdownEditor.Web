// The languages a fenced block of code is highlighted in (MaxPad's built-in ones, its Highlighting/Languages/*.json,
// as they are, each file's JSON an object here, in the order of their names; `highlighting.js` uses them). Each is a
// `name`, its `aliases`, whether it `ignoreCase`, its `rules` (a `token`, and a `pattern` or `words`) and its `spans` (a
// `token`, a `begin` and an `end`, across lines): MaxPad's manual, "Your own languages".

/** The names of the built-in languages' files, in the order of `BUILT_IN_LANGUAGES`. */
export const BUILT_IN_FILE_NAMES = [
    'csharp.json', 'c.json', 'css.json', 'java.json', 'javascript.json', 'json.json', 'markdown.json', 'pascal.json',
    'powershell.json', 'python.json', 'shell.json', 'sql.json', 'typescript.json', 'xml.json', 'yaml.json',
];

export const BUILT_IN_LANGUAGES = [
// (csharp.json)
{
  "name": "C#",
  "aliases": [
    "csharp",
    "cs",
    "c#"
  ],
  "rules": [
    {
      "token": "comment",
      "pattern": "//.*"
    },
    {
      "token": "preprocessor",
      "pattern": "^\\s*#\\s*\\w+.*"
    },
    {
      "token": "string",
      "pattern": "\\$?\"(?:[^\"\\\\]|\\\\.)*\""
    },
    {
      "token": "string",
      "pattern": "'(?:[^'\\\\]|\\\\.)'"
    },
    {
      "token": "keyword",
      "words": [
        "abstract",
        "as",
        "async",
        "await",
        "base",
        "break",
        "case",
        "catch",
        "checked",
        "class",
        "const",
        "continue",
        "default",
        "delegate",
        "do",
        "else",
        "enum",
        "event",
        "explicit",
        "extern",
        "finally",
        "fixed",
        "for",
        "foreach",
        "get",
        "goto",
        "if",
        "implicit",
        "in",
        "init",
        "interface",
        "internal",
        "is",
        "lock",
        "namespace",
        "new",
        "operator",
        "out",
        "override",
        "params",
        "partial",
        "private",
        "protected",
        "public",
        "readonly",
        "record",
        "ref",
        "required",
        "return",
        "sealed",
        "set",
        "sizeof",
        "stackalloc",
        "static",
        "struct",
        "switch",
        "this",
        "throw",
        "try",
        "typeof",
        "unchecked",
        "unsafe",
        "using",
        "value",
        "var",
        "virtual",
        "void",
        "volatile",
        "when",
        "where",
        "while",
        "yield"
      ]
    },
    {
      "token": "constant",
      "words": [
        "true",
        "false",
        "null"
      ]
    },
    {
      "token": "type",
      "words": [
        "bool",
        "byte",
        "char",
        "decimal",
        "double",
        "dynamic",
        "float",
        "int",
        "long",
        "nint",
        "nuint",
        "object",
        "sbyte",
        "short",
        "string",
        "uint",
        "ulong",
        "ushort"
      ]
    },
    {
      "token": "type",
      "pattern": "\\b[A-Z]\\w*(?=\\s*[.<\\[]|\\s+[A-Za-z_])"
    },
    {
      "token": "number",
      "pattern": "\\b(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\\d[\\d_]*(?:\\.\\d[\\d_]*)?(?:[eE][+-]?\\d+)?)[uUlLfFdDmMnN]*\\b"
    },
    {
      "token": "function",
      "pattern": "\\b[A-Za-z_]\\w*(?=\\s*\\()"
    }
  ],
  "spans": [
    {
      "token": "comment",
      "begin": "/\\*",
      "end": "\\*/"
    },
    {
      "token": "string",
      "begin": "@\"",
      "end": "\"(?!\")"
    },
    {
      "token": "string",
      "begin": "\"\"\"",
      "end": "\"\"\""
    }
  ]
},
// (c.json)
{
  "name": "C++",
  "aliases": [
    "cpp",
    "c++",
    "c",
    "h",
    "hpp",
    "cc",
    "cxx"
  ],
  "rules": [
    {
      "token": "comment",
      "pattern": "//.*"
    },
    {
      "token": "preprocessor",
      "pattern": "^\\s*#\\s*\\w+.*"
    },
    {
      "token": "string",
      "pattern": "\"(?:[^\"\\\\]|\\\\.)*\""
    },
    {
      "token": "string",
      "pattern": "'(?:[^'\\\\]|\\\\.)'"
    },
    {
      "token": "keyword",
      "words": [
        "alignas",
        "alignof",
        "auto",
        "break",
        "case",
        "catch",
        "class",
        "const",
        "constexpr",
        "const_cast",
        "continue",
        "decltype",
        "default",
        "delete",
        "do",
        "dynamic_cast",
        "else",
        "enum",
        "explicit",
        "export",
        "extern",
        "for",
        "friend",
        "goto",
        "if",
        "inline",
        "mutable",
        "namespace",
        "new",
        "noexcept",
        "operator",
        "private",
        "protected",
        "public",
        "register",
        "reinterpret_cast",
        "return",
        "sizeof",
        "static",
        "static_assert",
        "static_cast",
        "struct",
        "switch",
        "template",
        "this",
        "thread_local",
        "throw",
        "try",
        "typedef",
        "typeid",
        "typename",
        "union",
        "using",
        "virtual",
        "volatile",
        "while"
      ]
    },
    {
      "token": "constant",
      "words": [
        "true",
        "false",
        "nullptr",
        "NULL"
      ]
    },
    {
      "token": "type",
      "words": [
        "bool",
        "char",
        "char8_t",
        "char16_t",
        "char32_t",
        "double",
        "float",
        "int",
        "long",
        "short",
        "signed",
        "unsigned",
        "void",
        "wchar_t",
        "size_t"
      ]
    },
    {
      "token": "number",
      "pattern": "\\b(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\\d[\\d_]*(?:\\.\\d[\\d_]*)?(?:[eE][+-]?\\d+)?)[uUlLfFdDmMnN]*\\b"
    },
    {
      "token": "function",
      "pattern": "\\b[A-Za-z_]\\w*(?=\\s*\\()"
    }
  ],
  "spans": [
    {
      "token": "comment",
      "begin": "/\\*",
      "end": "\\*/"
    }
  ]
},
// (css.json)
{
  "name": "CSS",
  "aliases": [
    "css",
    "scss",
    "less"
  ],
  "rules": [
    {
      "token": "comment",
      "pattern": "//.*"
    },
    {
      "token": "string",
      "pattern": "\"(?:[^\"\\\\]|\\\\.)*\""
    },
    {
      "token": "string",
      "pattern": "'(?:[^'\\\\]|\\\\.)*'"
    },
    {
      "token": "keyword",
      "pattern": "@[\\w-]+"
    },
    {
      "token": "property",
      "pattern": "[\\w-]+(?=\\s*:(?!:))"
    },
    {
      "token": "constant",
      "pattern": "#[0-9a-fA-F]{3,8}\\b|![\\w]+"
    },
    {
      "token": "number",
      "pattern": "-?\\b\\d+(?:\\.\\d+)?(?:%|[a-zA-Z]+)?"
    },
    {
      "token": "tag",
      "pattern": "[.#][\\w-]+"
    }
  ],
  "spans": [
    {
      "token": "comment",
      "begin": "/\\*",
      "end": "\\*/"
    }
  ]
},
// (java.json)
{
  "name": "Java",
  "aliases": [
    "java",
    "kotlin",
    "kt"
  ],
  "rules": [
    {
      "token": "comment",
      "pattern": "//.*"
    },
    {
      "token": "attribute",
      "pattern": "@\\w+"
    },
    {
      "token": "string",
      "pattern": "\"(?:[^\"\\\\]|\\\\.)*\""
    },
    {
      "token": "string",
      "pattern": "'(?:[^'\\\\]|\\\\.)'"
    },
    {
      "token": "keyword",
      "words": [
        "abstract",
        "assert",
        "break",
        "case",
        "catch",
        "class",
        "const",
        "continue",
        "default",
        "do",
        "else",
        "enum",
        "extends",
        "final",
        "finally",
        "for",
        "fun",
        "goto",
        "if",
        "implements",
        "import",
        "instanceof",
        "interface",
        "native",
        "new",
        "object",
        "package",
        "private",
        "protected",
        "public",
        "return",
        "static",
        "strictfp",
        "super",
        "switch",
        "synchronized",
        "this",
        "throw",
        "throws",
        "transient",
        "try",
        "val",
        "var",
        "void",
        "volatile",
        "when",
        "while"
      ]
    },
    {
      "token": "constant",
      "words": [
        "true",
        "false",
        "null"
      ]
    },
    {
      "token": "type",
      "words": [
        "boolean",
        "byte",
        "char",
        "double",
        "float",
        "int",
        "long",
        "short"
      ]
    },
    {
      "token": "type",
      "pattern": "\\b[A-Z]\\w*(?=\\s*[.<\\[]|\\s+[A-Za-z_])"
    },
    {
      "token": "number",
      "pattern": "\\b(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\\d[\\d_]*(?:\\.\\d[\\d_]*)?(?:[eE][+-]?\\d+)?)[uUlLfFdDmMnN]*\\b"
    },
    {
      "token": "function",
      "pattern": "\\b[A-Za-z_]\\w*(?=\\s*\\()"
    }
  ],
  "spans": [
    {
      "token": "comment",
      "begin": "/\\*",
      "end": "\\*/"
    },
    {
      "token": "string",
      "begin": "\"\"\"",
      "end": "\"\"\""
    }
  ]
},
// (javascript.json)
{
  "name": "JavaScript",
  "aliases": [
    "javascript",
    "js",
    "jsx",
    "mjs",
    "cjs",
    "node"
  ],
  "rules": [
    {
      "token": "comment",
      "pattern": "//.*"
    },
    {
      "token": "string",
      "pattern": "\"(?:[^\"\\\\]|\\\\.)*\""
    },
    {
      "token": "string",
      "pattern": "'(?:[^'\\\\]|\\\\.)*'"
    },
    {
      "token": "keyword",
      "words": [
        "async",
        "await",
        "break",
        "case",
        "catch",
        "class",
        "const",
        "continue",
        "debugger",
        "default",
        "delete",
        "do",
        "else",
        "export",
        "extends",
        "finally",
        "for",
        "from",
        "function",
        "get",
        "if",
        "import",
        "in",
        "instanceof",
        "let",
        "new",
        "of",
        "return",
        "set",
        "static",
        "super",
        "switch",
        "this",
        "throw",
        "try",
        "typeof",
        "var",
        "void",
        "while",
        "with",
        "yield"
      ]
    },
    {
      "token": "constant",
      "words": [
        "true",
        "false",
        "null",
        "undefined",
        "NaN",
        "Infinity"
      ]
    },
    {
      "token": "number",
      "pattern": "\\b(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\\d[\\d_]*(?:\\.\\d[\\d_]*)?(?:[eE][+-]?\\d+)?)[uUlLfFdDmMnN]*\\b"
    },
    {
      "token": "function",
      "pattern": "\\b[A-Za-z_]\\w*(?=\\s*\\()"
    }
  ],
  "spans": [
    {
      "token": "comment",
      "begin": "/\\*",
      "end": "\\*/"
    },
    {
      "token": "string",
      "begin": "`",
      "end": "(?<!\\\\)`"
    }
  ]
},
// (json.json)
{
  "name": "JSON",
  "aliases": [
    "json",
    "jsonc",
    "json5"
  ],
  "rules": [
    {
      "token": "comment",
      "pattern": "//.*"
    },
    {
      "token": "property",
      "pattern": "\"(?:[^\"\\\\]|\\\\.)*\"(?=\\s*:)"
    },
    {
      "token": "string",
      "pattern": "\"(?:[^\"\\\\]|\\\\.)*\""
    },
    {
      "token": "constant",
      "words": [
        "true",
        "false",
        "null"
      ]
    },
    {
      "token": "number",
      "pattern": "-?\\b(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\\d[\\d_]*(?:\\.\\d[\\d_]*)?(?:[eE][+-]?\\d+)?)[uUlLfFdDmMnN]*\\b"
    }
  ],
  "spans": [
    {
      "token": "comment",
      "begin": "/\\*",
      "end": "\\*/"
    }
  ]
},
// (markdown.json)
{
  "name": "Markdown",
  "aliases": [
    "markdown",
    "md"
  ],
  "rules": [
    {
      "token": "keyword",
      "pattern": "^ {0,3}#{1,6}(?=\\s|$).*"
    },
    {
      "token": "string",
      "pattern": "`[^`]*`"
    },
    {
      "token": "function",
      "pattern": "!?\\[[^\\]]*\\]\\([^)]*\\)"
    },
    {
      "token": "type",
      "pattern": "\\*\\*[^*]+\\*\\*|__[^_]+__"
    },
    {
      "token": "variable",
      "pattern": "(?<![*\\w])\\*[^*\\s][^*]*\\*|(?<![_\\w])_[^_\\s][^_]*_"
    },
    {
      "token": "operator",
      "pattern": "^\\s*(?:[-*+]|\\d+[.)])(?=\\s)|^\\s*>+"
    },
    {
      "token": "constant",
      "pattern": "^ {0,3}(?:-{3,}|\\*{3,}|_{3,})\\s*$"
    }
  ],
  "spans": [
    {
      "token": "comment",
      "begin": "<!--",
      "end": "-->"
    }
  ]
},
// (pascal.json)
{
  "name": "Pascal",
  "aliases": [
    "pascal",
    "delphi",
    "pas",
    "objectpascal",
    "dpr"
  ],
  "ignoreCase": true,
  "rules": [
    {
      "token": "comment",
      "pattern": "//.*"
    },
    {
      "token": "preprocessor",
      "pattern": "\\{\\$[^}]*\\}"
    },
    {
      "token": "string",
      "pattern": "'(?:[^']|'')*'"
    },
    {
      "token": "keyword",
      "words": [
        "and",
        "array",
        "as",
        "asm",
        "begin",
        "case",
        "class",
        "const",
        "constructor",
        "destructor",
        "div",
        "do",
        "downto",
        "else",
        "end",
        "except",
        "exports",
        "file",
        "finalization",
        "finally",
        "for",
        "function",
        "goto",
        "if",
        "implementation",
        "in",
        "inherited",
        "initialization",
        "inline",
        "interface",
        "is",
        "label",
        "library",
        "mod",
        "nil",
        "not",
        "object",
        "of",
        "or",
        "out",
        "packed",
        "procedure",
        "program",
        "property",
        "raise",
        "record",
        "repeat",
        "resourcestring",
        "set",
        "shl",
        "shr",
        "string",
        "then",
        "threadvar",
        "to",
        "try",
        "type",
        "unit",
        "until",
        "uses",
        "var",
        "while",
        "with",
        "xor",
        "override",
        "virtual",
        "abstract",
        "private",
        "protected",
        "public",
        "published",
        "strict"
      ]
    },
    {
      "token": "constant",
      "words": [
        "true",
        "false",
        "nil",
        "self",
        "result"
      ]
    },
    {
      "token": "type",
      "words": [
        "boolean",
        "byte",
        "cardinal",
        "char",
        "double",
        "extended",
        "int64",
        "integer",
        "longint",
        "pchar",
        "pointer",
        "real",
        "shortint",
        "single",
        "smallint",
        "uint64",
        "variant",
        "word"
      ]
    },
    {
      "token": "number",
      "pattern": "\\$[0-9a-fA-F]+|\\b\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?\\b"
    }
  ],
  "spans": [
    {
      "token": "comment",
      "begin": "\\{(?!\\$)",
      "end": "\\}"
    },
    {
      "token": "comment",
      "begin": "\\(\\*",
      "end": "\\*\\)"
    }
  ]
},
// (powershell.json)
{
  "name": "PowerShell",
  "aliases": [
    "powershell",
    "ps1",
    "pwsh",
    "ps",
    "psm1"
  ],
  "ignoreCase": true,
  "rules": [
    {
      "token": "comment",
      "pattern": "#.*"
    },
    {
      "token": "string",
      "pattern": "\"(?:[^\"`]|`.)*\""
    },
    {
      "token": "string",
      "pattern": "'(?:[^']|'')*'"
    },
    {
      "token": "variable",
      "pattern": "\\$[\\w:]+|\\$\\{[^}]*\\}"
    },
    {
      "token": "keyword",
      "words": [
        "begin",
        "break",
        "catch",
        "class",
        "continue",
        "data",
        "do",
        "dynamicparam",
        "else",
        "elseif",
        "end",
        "enum",
        "exit",
        "filter",
        "finally",
        "for",
        "foreach",
        "from",
        "function",
        "if",
        "in",
        "param",
        "process",
        "return",
        "switch",
        "throw",
        "trap",
        "try",
        "until",
        "using",
        "while"
      ]
    },
    {
      "token": "operator",
      "pattern": "-(?:eq|ne|gt|ge|lt|le|like|notlike|match|notmatch|contains|notcontains|in|notin|" +
        "and|or|not|is|isnot|as|replace|split|join|f)\\b"
    },
    {
      "token": "function",
      "pattern": "\\b[A-Za-z]+-[A-Za-z]+\\b"
    },
    {
      "token": "type",
      "pattern": "\\[[\\w.]+\\]"
    },
    {
      "token": "number",
      "pattern": "\\b(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\\d[\\d_]*(?:\\.\\d[\\d_]*)?(?:[eE][+-]?\\d+)?)[uUlLfFdDmMnN]*\\b"
    }
  ],
  "spans": [
    {
      "token": "comment",
      "begin": "<#",
      "end": "#>"
    },
    {
      "token": "string",
      "begin": "@\"",
      "end": "^\"@"
    },
    {
      "token": "string",
      "begin": "@'",
      "end": "^'@"
    }
  ]
},
// (python.json)
{
  "name": "Python",
  "aliases": [
    "python",
    "py",
    "python3",
    "py3"
  ],
  "rules": [
    {
      "token": "comment",
      "pattern": "#.*"
    },
    {
      "token": "attribute",
      "pattern": "^\\s*@[\\w.]+"
    },
    {
      "token": "string",
      "pattern": "[rbuRBUfF]{0,2}\"(?:[^\"\\\\]|\\\\.)*\""
    },
    {
      "token": "string",
      "pattern": "[rbuRBUfF]{0,2}'(?:[^'\\\\]|\\\\.)*'"
    },
    {
      "token": "keyword",
      "words": [
        "and",
        "as",
        "assert",
        "async",
        "await",
        "break",
        "class",
        "continue",
        "def",
        "del",
        "elif",
        "else",
        "except",
        "finally",
        "for",
        "from",
        "global",
        "if",
        "import",
        "in",
        "is",
        "lambda",
        "match",
        "nonlocal",
        "not",
        "or",
        "pass",
        "raise",
        "return",
        "try",
        "while",
        "with",
        "yield"
      ]
    },
    {
      "token": "constant",
      "words": [
        "True",
        "False",
        "None",
        "self",
        "cls"
      ]
    },
    {
      "token": "type",
      "words": [
        "bool",
        "bytes",
        "dict",
        "float",
        "frozenset",
        "int",
        "list",
        "object",
        "set",
        "str",
        "tuple"
      ]
    },
    {
      "token": "number",
      "pattern": "\\b(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\\d[\\d_]*(?:\\.\\d[\\d_]*)?(?:[eE][+-]?\\d+)?)[uUlLfFdDmMnN]*\\b"
    },
    {
      "token": "function",
      "pattern": "\\b[A-Za-z_]\\w*(?=\\s*\\()"
    }
  ],
  "spans": [
    {
      "token": "string",
      "begin": "[rbuRBUfF]{0,2}\"\"\"",
      "end": "\"\"\""
    },
    {
      "token": "string",
      "begin": "[rbuRBUfF]{0,2}'''",
      "end": "'''"
    }
  ]
},
// (shell.json)
{
  "name": "Shell",
  "aliases": [
    "bash",
    "sh",
    "shell",
    "zsh",
    "console",
    "shellscript"
  ],
  "rules": [
    {
      "token": "comment",
      "pattern": "(?<![\\w$])#.*"
    },
    {
      "token": "string",
      "pattern": "\"(?:[^\"\\\\]|\\\\.)*\""
    },
    {
      "token": "string",
      "pattern": "'[^']*'"
    },
    {
      "token": "variable",
      "pattern": "\\$\\{[^}]*\\}|\\$\\w+|\\$[?#@*!$0-9-]"
    },
    {
      "token": "keyword",
      "words": [
        "case",
        "do",
        "done",
        "elif",
        "else",
        "esac",
        "export",
        "fi",
        "for",
        "function",
        "if",
        "in",
        "local",
        "readonly",
        "return",
        "select",
        "then",
        "until",
        "while"
      ]
    },
    {
      "token": "function",
      "words": [
        "alias",
        "cd",
        "echo",
        "eval",
        "exec",
        "exit",
        "printf",
        "read",
        "set",
        "shift",
        "source",
        "test",
        "trap",
        "unset"
      ]
    },
    {
      "token": "number",
      "pattern": "\\b\\d+\\b"
    }
  ]
},
// (sql.json)
{
  "name": "SQL",
  "aliases": [
    "sql",
    "tsql",
    "mysql",
    "postgresql",
    "psql",
    "sqlite",
    "plsql"
  ],
  "ignoreCase": true,
  "rules": [
    {
      "token": "comment",
      "pattern": "--.*"
    },
    {
      "token": "string",
      "pattern": "'(?:[^']|'')*'"
    },
    {
      "token": "variable",
      "pattern": "@@?\\w+|:\\w+"
    },
    {
      "token": "keyword",
      "words": [
        "add",
        "all",
        "alter",
        "and",
        "any",
        "as",
        "asc",
        "begin",
        "between",
        "by",
        "case",
        "check",
        "column",
        "commit",
        "constraint",
        "create",
        "cross",
        "database",
        "default",
        "delete",
        "desc",
        "distinct",
        "drop",
        "else",
        "end",
        "exec",
        "execute",
        "exists",
        "foreign",
        "from",
        "full",
        "function",
        "group",
        "having",
        "if",
        "in",
        "index",
        "inner",
        "insert",
        "intersect",
        "into",
        "is",
        "join",
        "key",
        "left",
        "like",
        "limit",
        "merge",
        "not",
        "null",
        "offset",
        "on",
        "or",
        "order",
        "outer",
        "over",
        "partition",
        "primary",
        "procedure",
        "references",
        "return",
        "returns",
        "right",
        "rollback",
        "select",
        "set",
        "table",
        "then",
        "top",
        "transaction",
        "trigger",
        "truncate",
        "union",
        "unique",
        "update",
        "values",
        "view",
        "when",
        "where",
        "while",
        "with"
      ]
    },
    {
      "token": "type",
      "words": [
        "bigint",
        "binary",
        "bit",
        "blob",
        "boolean",
        "char",
        "date",
        "datetime",
        "datetime2",
        "decimal",
        "double",
        "float",
        "int",
        "integer",
        "money",
        "nchar",
        "ntext",
        "numeric",
        "nvarchar",
        "real",
        "smallint",
        "text",
        "time",
        "timestamp",
        "tinyint",
        "uniqueidentifier",
        "varbinary",
        "varchar",
        "xml"
      ]
    },
    {
      "token": "constant",
      "words": [
        "true",
        "false",
        "null"
      ]
    },
    {
      "token": "number",
      "pattern": "\\b(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\\d[\\d_]*(?:\\.\\d[\\d_]*)?(?:[eE][+-]?\\d+)?)[uUlLfFdDmMnN]*\\b"
    },
    {
      "token": "function",
      "pattern": "\\b[A-Za-z_]\\w*(?=\\s*\\()"
    }
  ],
  "spans": [
    {
      "token": "comment",
      "begin": "/\\*",
      "end": "\\*/"
    }
  ]
},
// (typescript.json)
{
  "name": "TypeScript",
  "aliases": [
    "typescript",
    "ts",
    "tsx"
  ],
  "rules": [
    {
      "token": "comment",
      "pattern": "//.*"
    },
    {
      "token": "string",
      "pattern": "\"(?:[^\"\\\\]|\\\\.)*\""
    },
    {
      "token": "string",
      "pattern": "'(?:[^'\\\\]|\\\\.)*'"
    },
    {
      "token": "attribute",
      "pattern": "@\\w+"
    },
    {
      "token": "keyword",
      "words": [
        "abstract",
        "as",
        "async",
        "await",
        "break",
        "case",
        "catch",
        "class",
        "const",
        "constructor",
        "continue",
        "debugger",
        "declare",
        "default",
        "delete",
        "do",
        "else",
        "enum",
        "export",
        "extends",
        "finally",
        "for",
        "from",
        "function",
        "get",
        "if",
        "implements",
        "import",
        "in",
        "infer",
        "instanceof",
        "interface",
        "is",
        "keyof",
        "let",
        "module",
        "namespace",
        "new",
        "of",
        "private",
        "protected",
        "public",
        "readonly",
        "return",
        "satisfies",
        "set",
        "static",
        "super",
        "switch",
        "this",
        "throw",
        "try",
        "type",
        "typeof",
        "var",
        "void",
        "while",
        "with",
        "yield"
      ]
    },
    {
      "token": "constant",
      "words": [
        "true",
        "false",
        "null",
        "undefined",
        "NaN",
        "Infinity"
      ]
    },
    {
      "token": "type",
      "words": [
        "any",
        "bigint",
        "boolean",
        "never",
        "number",
        "object",
        "string",
        "symbol",
        "unknown"
      ]
    },
    {
      "token": "type",
      "pattern": "\\b[A-Z]\\w*(?=\\s*[.<\\[]|\\s+[A-Za-z_])"
    },
    {
      "token": "number",
      "pattern": "\\b(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\\d[\\d_]*(?:\\.\\d[\\d_]*)?(?:[eE][+-]?\\d+)?)[uUlLfFdDmMnN]*\\b"
    },
    {
      "token": "function",
      "pattern": "\\b[A-Za-z_]\\w*(?=\\s*\\()"
    }
  ],
  "spans": [
    {
      "token": "comment",
      "begin": "/\\*",
      "end": "\\*/"
    },
    {
      "token": "string",
      "begin": "`",
      "end": "(?<!\\\\)`"
    }
  ]
},
// (xml.json)
{
  "name": "XML",
  "aliases": [
    "xml",
    "html",
    "htm",
    "xhtml",
    "xaml",
    "svg",
    "csproj",
    "plist"
  ],
  "rules": [
    {
      "token": "preprocessor",
      "pattern": "<\\?[\\s\\S]*?\\?>|<!DOCTYPE[^>]*>"
    },
    {
      "token": "tag",
      "pattern": "</?[\\w:.-]+|/?>"
    },
    {
      "token": "attribute",
      "pattern": "\\b[\\w:.-]+(?=\\s*=)"
    },
    {
      "token": "string",
      "pattern": "\"(?:[^\"\\\\]|\\\\.)*\""
    },
    {
      "token": "string",
      "pattern": "'(?:[^'\\\\]|\\\\.)*'"
    },
    {
      "token": "constant",
      "pattern": "&[#\\w]+;"
    }
  ],
  "spans": [
    {
      "token": "comment",
      "begin": "<!--",
      "end": "-->"
    },
    {
      "token": "string",
      "begin": "<!\\[CDATA\\[",
      "end": "\\]\\]>"
    }
  ]
},
// (yaml.json)
{
  "name": "YAML",
  "aliases": [
    "yaml",
    "yml"
  ],
  "rules": [
    {
      "token": "comment",
      "pattern": "(?<!\\S)#.*"
    },
    {
      "token": "property",
      "pattern": "^[\\s-]*[\\w./-]+(?=\\s*:(?:\\s|$))"
    },
    {
      "token": "string",
      "pattern": "\"(?:[^\"\\\\]|\\\\.)*\""
    },
    {
      "token": "string",
      "pattern": "'(?:[^']|'')*'"
    },
    {
      "token": "keyword",
      "pattern": "^---$|^\\.\\.\\.$"
    },
    {
      "token": "constant",
      "words": [
        "true",
        "false",
        "null",
        "yes",
        "no",
        "on",
        "off"
      ]
    },
    {
      "token": "number",
      "pattern": "-?\\b\\d+(?:\\.\\d+)?\\b"
    },
    {
      "token": "attribute",
      "pattern": "[&*][\\w-]+|![\\w!]+"
    }
  ]
},
];
