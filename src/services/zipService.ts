import JSZip from "jszip";

export interface ProjectFile {
  name: string;
  path: string;
  content: string | Uint8Array;
  isBinary: boolean;
}

export interface ProjectStructure {
  files: ProjectFile[];
  language: "html" | "python" | "node" | "php" | "unknown";
  framework?: string;
  originalName: string;
}

export class ZipService {
  /**
   * Extracts a ZIP file and returns a flat list of files.
   */
  static async extractZip(file: File): Promise<ProjectStructure> {
    const zip = new JSZip();
    const contents = await zip.loadAsync(file);
    const files: ProjectFile[] = [];

    for (const [path, zipEntry] of Object.entries(contents.files)) {
      if (zipEntry.dir) continue;

      // Skip junk files
      if (this.isJunkFile(path)) continue;

      const isBinary = this.checkIsBinary(path);
      const content = isBinary 
        ? await zipEntry.async("uint8array")
        : await zipEntry.async("string");

      files.push({
        name: path.split("/").pop() || "",
        path,
        content,
        isBinary,
      });
    }

    const language = this.detectLanguage(files);
    const framework = this.detectFramework(files, language);

    return {
      files,
      language,
      framework,
      originalName: file.name.replace(".zip", ""),
    };
  }

  /**
   * Reorganizes the project based on detected language and best practices.
   */
  static reorganize(structure: ProjectStructure, options: { autoClean?: boolean; standardizeNames?: boolean } = {}): ProjectStructure {
    const newFiles: ProjectFile[] = [];
    const { language, files } = structure;
    const { autoClean = true, standardizeNames = true } = options;

    // Filter out junk files if autoClean is enabled
    const filteredFiles = autoClean 
      ? files.filter(f => !this.isJunkFile(f.path))
      : files;

    // Basic organization logic
    filteredFiles.forEach((file) => {
      let newPath = file.path;
      let newName = file.name;

      // Standardize nomenclature (kebab-case for files, PascalCase for components)
      if (standardizeNames && !file.isBinary) {
        if (/^[A-Z]/.test(newName)) {
          // Keep PascalCase for components
        } else {
          newName = this.toKebabCase(newName);
        }
      }

      // Remove leading directory if it's a single root folder (common in ZIPs)
      const pathParts = newPath.split("/");
      if (pathParts.length > 1 && this.isSingleRoot(filteredFiles, pathParts[0])) {
        newPath = pathParts.slice(1).join("/");
      }

      // Apply language-specific reorganization
      if (language === "html") {
        newPath = this.organizeFrontend(newPath, newName);
      } else if (language === "node") {
        newPath = this.organizeNode(newPath, newName);
      } else if (language === "python") {
        newPath = this.organizePython(newPath, newName);
      }

      newFiles.push({ ...file, name: newName, path: newPath });
    });

    // Add essential files if missing
    this.addEssentialFiles(newFiles, language, structure.originalName, structure.framework);

    return { ...structure, files: newFiles };
  }

  private static toKebabCase(str: string): string {
    const lastDotIndex = str.lastIndexOf(".");
    if (lastDotIndex === -1) {
      return str
        .replace(/([a-z])([A-Z])/g, "$1-$2")
        .replace(/[\s_]+/g, "-")
        .toLowerCase();
    }
    
    const name = str.substring(0, lastDotIndex);
    const ext = str.substring(lastDotIndex);
    
    const kebabName = name
      .replace(/([a-z])([A-Z])/g, "$1-$2")
      .replace(/[\s_]+/g, "-")
      .toLowerCase();
      
    return `${kebabName}${ext}`;
  }

  private static isJunkFile(path: string): boolean {
    const junkPatterns = [
      "__MACOSX",
      ".DS_Store",
      "Thumbs.db",
      ".git/",
      "node_modules/",
      "venv/",
      ".pyc",
      "npm-debug.log",
    ];
    return junkPatterns.some((pattern) => path.includes(pattern));
  }

  private static checkIsBinary(path: string): boolean {
    const binaryExtensions = [".png", ".jpg", ".jpeg", ".gif", ".pdf", ".zip", ".exe", ".dll", ".so", ".pyc"];
    return binaryExtensions.some((ext) => path.toLowerCase().endsWith(ext));
  }

  private static detectLanguage(files: ProjectFile[]): ProjectStructure["language"] {
    const extensions = files.map((f) => f.name.split(".").pop()?.toLowerCase());
    
    if (extensions.includes("html")) return "html";
    if (extensions.includes("py")) return "python";
    if (extensions.includes("php")) return "php";
    if (files.some(f => f.name === "package.json")) return "node";
    
    return "unknown";
  }

  private static detectFramework(files: ProjectFile[], language: string): string | undefined {
    if (language === "node") {
      const pkg = files.find(f => f.name === "package.json");
      if (pkg && typeof pkg.content === "string") {
        if (pkg.content.includes("react")) return "React";
        if (pkg.content.includes("vue")) return "Vue";
        if (pkg.content.includes("express")) return "Express";
      }
    }
    if (language === "python") {
      if (files.some(f => f.name === "manage.py")) return "Django";
      if (files.some(f => f.content.toString().includes("Flask"))) return "Flask";
    }
    return undefined;
  }

  private static isSingleRoot(files: ProjectFile[], root: string): boolean {
    return files.every((f) => f.path.startsWith(root + "/"));
  }

  private static organizeFrontend(path: string, name: string): string {
    if (name === "index.html") return name;

    const lowerName = name.toLowerCase();

    // Styles
    if (lowerName.endsWith(".css") || lowerName.endsWith(".scss") || lowerName.endsWith(".sass")) {
      return `src/styles/${name}`;
    }

    // Components (heuristic: starts with uppercase, contains 'component', or in components folder)
    if (
      (/^[A-Z]/.test(name) && (name.endsWith(".js") || name.endsWith(".jsx") || name.endsWith(".tsx") || name.endsWith(".ts"))) ||
      lowerName.includes("component") ||
      path.toLowerCase().includes("components/")
    ) {
      return `src/components/${name}`;
    }

    // Utils / Services
    if (
      lowerName.includes("util") ||
      lowerName.includes("helper") ||
      lowerName.includes("api") ||
      lowerName.includes("service") ||
      lowerName.includes("store") ||
      lowerName.includes("hook") ||
      lowerName.includes("lib") ||
      lowerName.includes("constant") ||
      path.toLowerCase().includes("utils/") ||
      path.toLowerCase().includes("helpers/") ||
      path.toLowerCase().includes("services/")
    ) {
      return `src/utils/${name}`;
    }

    if (name.endsWith(".js") || name.endsWith(".jsx") || name.endsWith(".tsx") || name.endsWith(".ts")) {
      if (name === "main.js" || name === "main.tsx" || name === "App.tsx" || name === "App.js") return `src/${name}`;
      return `src/js/${name}`;
    }

    if (this.checkIsBinary(name)) return `src/assets/images/${name}`;

    return `src/${path}`;
  }

  private static organizeNode(path: string, name: string): string {
    if (["package.json", "package-lock.json", ".gitignore", "README.md", "tsconfig.json", "env.example", ".env"].includes(name)) return name;

    const lowerName = name.toLowerCase();

    if (lowerName.includes("controller")) return `src/controllers/${name}`;
    if (lowerName.includes("model") || lowerName.includes("schema") || lowerName.includes("entity")) return `src/models/${name}`;
    if (lowerName.includes("route") || lowerName.includes("router")) return `src/routes/${name}`;
    if (lowerName.includes("middleware")) return `src/middlewares/${name}`;
    if (lowerName.includes("config") || lowerName.includes("database") || lowerName.includes("db")) return `src/config/${name}`;
    if (lowerName.includes("util") || lowerName.includes("helper") || lowerName.includes("service")) return `src/utils/${name}`;

    if (path.startsWith("src/")) return path;
    if (name === "server.js" || name === "app.js" || name === "index.js" || name === "main.ts") return `src/${name}`;
    
    return `src/${path}`;
  }

  private static organizePython(path: string, name: string): string {
    if (["requirements.txt", "README.md", ".gitignore", "setup.py"].includes(name)) return name;
    return path;
  }

  private static addEssentialFiles(files: ProjectFile[], language: string, projectName: string, framework?: string) {
    // VS Code Settings
    if (!files.some(f => f.path === ".vscode/settings.json")) {
      files.push({
        name: "settings.json",
        path: ".vscode/settings.json",
        content: JSON.stringify({
          "editor.formatOnSave": true,
          "editor.tabSize": 2,
          "editor.defaultFormatter": "esbenp.prettier-vscode",
          "files.exclude": {
            "**/.DS_Store": true,
            "**/node_modules": true,
            "**/dist": true,
            "**/build": true
          },
          "explorer.compactFolders": false
        }, null, 2),
        isBinary: false
      });
    }

    // VS Code Extensions
    if (!files.some(f => f.path === ".vscode/extensions.json")) {
      const recommendations = ["esbenp.prettier-vscode", "dbaeumer.vscode-eslint"];
      if (language === "python") recommendations.push("ms-python.python");
      if (language === "html") recommendations.push("ritwickdey.liveserver");
      
      files.push({
        name: "extensions.json",
        path: ".vscode/extensions.json",
        content: JSON.stringify({ recommendations }, null, 2),
        isBinary: false
      });
    }

    if (!files.some(f => f.name.toLowerCase() === "readme.md")) {
      files.push({
        name: "README.md",
        path: "README.md",
        content: `# ${projectName}\n\nProject organized by **Zip2Dev**.\n\n## 🚀 Project Overview\n- **Language**: ${language}\n- **Framework**: ${framework || "Vanilla"}\n- **Structure**: Clean, professional, and VS Code optimized.\n\n## 🛠️ VS Code Setup\n1. Open this folder in **Visual Studio Code**.\n2. When prompted, install the **Recommended Extensions**.\n3. The project is pre-configured with \`.vscode/settings.json\` for automatic formatting.\n\n## 📁 Directory Structure\n- \`/src\`: Main source code.\n- \`/src/components\`: UI Components.\n- \`/src/utils\`: Helpers and services.\n- \`/src/styles\`: CSS/SCSS files.\n\n---\n*Generated with Zip2Dev - Transforming messy code into professional projects.*`,
        isBinary: false
      });
    }

    if (!files.some(f => f.name === ".gitignore")) {
      files.push({
        name: ".gitignore",
        path: ".gitignore",
        content: "node_modules/\n.DS_Store\n*.log\nvenv/\n__pycache__/\n.env\ndist/\nbuild/\n",
        isBinary: false
      });
    }

    if (language === "node" && !files.some(f => f.name === "package.json")) {
      files.push({
        name: "package.json",
        path: "package.json",
        content: JSON.stringify({
          name: projectName.toLowerCase().replace(/\s+/g, "-"),
          version: "1.0.0",
          description: "Organized by Zip2Dev",
          main: "src/index.js",
          scripts: {
            start: "node src/index.js",
            dev: "nodemon src/index.js"
          },
          dependencies: {}
        }, null, 2),
        isBinary: false
      });
    }

    if (language === "python" && !files.some(f => f.name === "requirements.txt")) {
      files.push({
        name: "requirements.txt",
        path: "requirements.txt",
        content: "# Add your dependencies here\n",
        isBinary: false
      });
    }
  }

  static async generateZip(files: ProjectFile[]): Promise<Blob> {
    const zip = new JSZip();
    files.forEach((file) => {
      zip.file(file.path, file.content);
    });
    return await zip.generateAsync({ type: "blob" });
  }
}
