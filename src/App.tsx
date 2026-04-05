import React, { useState, useCallback } from "react";
import { 
  Upload, 
  FileCode, 
  Folder, 
  Download, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle,
  ChevronRight,
  ChevronDown,
  Trash2,
  Settings,
  Github,
  Monitor,
  Layout,
  Terminal,
  Search,
  Menu,
  X
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ZipService, ProjectStructure, ProjectFile } from "./services/zipService";
import { cn } from "./lib/utils";

// --- Components ---

const FileIcon = ({ name }: { name: string }) => {
  const ext = name.split(".").pop()?.toLowerCase();
  if (["js", "ts", "jsx", "tsx"].includes(ext || "")) return <FileCode className="w-4 h-4 text-yellow-400" />;
  if (["html", "htm"].includes(ext || "")) return <FileCode className="w-4 h-4 text-orange-500" />;
  if (["css", "scss", "less"].includes(ext || "")) return <FileCode className="w-4 h-4 text-blue-400" />;
  if (["py"].includes(ext || "")) return <FileCode className="w-4 h-4 text-blue-500" />;
  if (["php"].includes(ext || "")) return <FileCode className="w-4 h-4 text-indigo-400" />;
  if (["json"].includes(ext || "")) return <FileCode className="w-4 h-4 text-yellow-500" />;
  if (["md"].includes(ext || "")) return <FileCode className="w-4 h-4 text-gray-400" />;
  return <FileCode className="w-4 h-4 text-gray-300" />;
};

const TreeItem = ({ name, path, isDir = false, level = 0 }: { name: string, path: string, isDir?: boolean, level?: number }) => {
  const [isOpen, setIsOpen] = useState(true);
  
  return (
    <div className="select-none">
      <div 
        className={cn(
          "flex items-center gap-2 py-1 px-2 hover:bg-[#2a2d2e] cursor-pointer text-sm transition-colors",
          level > 0 && "ml-4"
        )}
        onClick={() => setIsOpen(!isOpen)}
      >
        {isDir ? (
          <>
            {isOpen ? <ChevronDown className="w-3 h-3 text-gray-400" /> : <ChevronRight className="w-3 h-3 text-gray-400" />}
            <Folder className="w-4 h-4 text-blue-400 fill-blue-400/20" />
          </>
        ) : (
          <FileIcon name={name} />
        )}
        <span className="text-gray-300 truncate">{name}</span>
      </div>
    </div>
  );
};

const FileTree = ({ files, title }: { files: ProjectFile[], title: string }) => {
  // Simple tree builder (could be more robust)
  const tree: any = {};
  files.forEach(f => {
    const parts = f.path.split("/");
    let current = tree;
    parts.forEach((part, i) => {
      if (!current[part]) {
        current[part] = i === parts.length - 1 ? null : {};
      }
      current = current[part];
    });
  });

  const renderTree = (node: Record<string, any>, level = 0, path = "") => {
    return Object.entries(node).sort(([a, b]) => {
      // Directories first
      const aIsDir = node[a] !== null;
      const bIsDir = node[b] !== null;
      if (aIsDir && !bIsDir) return -1;
      if (!aIsDir && bIsDir) return 1;
      return (a as string).localeCompare(b as string);
    }).map(([name, children]) => {
      const currentPath = path ? `${path}/${name}` : name;
      const isDir = children !== null;
      
      return (
        <div key={currentPath}>
          <TreeItem name={name} path={currentPath} isDir={isDir} level={level} />
          {isDir && renderTree(children, level + 1, currentPath)}
        </div>
      );
    });
  };

  return (
    <div className="flex flex-col h-full bg-[#1e1e1e] border border-[#333] rounded-lg overflow-hidden">
      <div className="bg-[#252526] px-4 py-2 border-b border-[#333] flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{title}</span>
        <span className="text-xs text-gray-500">{files.length} files</span>
      </div>
      <div className="flex-1 overflow-y-auto p-2 custom-scrollbar">
        {renderTree(tree)}
      </div>
    </div>
  );
};

// --- Main App ---

export default function App() {
  const [originalProject, setOriginalProject] = useState<ProjectStructure | null>(null);
  const [organizedProject, setOrganizedProject] = useState<ProjectStructure | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  // UI State
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isGithubOpen, setIsGithubOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [showTerminal, setShowTerminal] = useState(false);
  const [autoClean, setAutoClean] = useState(true);
  const [standardizeNames, setStandardizeNames] = useState(true);

  const handleFile = async (file: File) => {
    if (!file.name.endsWith(".zip")) {
      setError("Please upload a valid .zip file.");
      return;
    }

    setIsProcessing(true);
    setError(null);
    try {
      const extracted = await ZipService.extractZip(file);
      setOriginalProject(extracted);
      
      // Auto-organize with current options
      const organized = ZipService.reorganize(extracted, { autoClean, standardizeNames });
      setOrganizedProject(organized);
    } catch (err) {
      setError("Failed to process ZIP file. It might be corrupted or invalid.");
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  // Re-organize when options change
  React.useEffect(() => {
    if (originalProject) {
      const organized = ZipService.reorganize(originalProject, { autoClean, standardizeNames });
      setOrganizedProject(organized);
    }
  }, [autoClean, standardizeNames, originalProject]);

  const getChangesSummary = () => {
    if (!originalProject || !organizedProject) return null;
    
    const removedCount = originalProject.files.length - organizedProject.files.filter(f => !f.path.includes(".gitignore") && !f.path.includes("README.md")).length;
    const movedCount = organizedProject.files.filter((f, i) => {
      const original = originalProject.files.find(of => of.name === f.name);
      return original && original.path !== f.path;
    }).length;

    return {
      removed: removedCount > 0 ? removedCount : 0,
      moved: movedCount,
      language: organizedProject.language,
      framework: organizedProject.framework
    };
  };

  const summary = getChangesSummary();

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  }, []);

  const handleDownload = async () => {
    if (!organizedProject) return;
    const blob = await ZipService.generateZip(organizedProject.files);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${organizedProject.originalName}-dev.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const reset = () => {
    setOriginalProject(null);
    setOrganizedProject(null);
    setError(null);
    setIsMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#0d1117] text-gray-300 font-sans selection:bg-blue-500/30">
      {/* Sidebar (VS Code Style) */}
      <div className="fixed left-0 top-0 bottom-0 w-12 bg-[#161b22] border-r border-[#30363d] flex flex-col items-center py-4 gap-4 z-50">
        <div 
          className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-xl shadow-lg shadow-blue-500/20 cursor-pointer hover:bg-blue-500 transition-colors"
          onClick={reset}
        >
          Z
        </div>
        <div className="flex-1 flex flex-col gap-6 mt-4">
          <Monitor 
            className={cn("w-6 h-6 cursor-pointer transition-colors", !originalProject ? "text-blue-500" : "text-gray-500 hover:text-white")} 
            onClick={() => !originalProject && reset()}
          />
          <Layout 
            className={cn("w-6 h-6 cursor-pointer transition-colors", originalProject && !showTerminal ? "text-blue-500" : "text-gray-500 hover:text-white")} 
            onClick={() => originalProject && setShowTerminal(false)}
          />
          <Terminal 
            className={cn("w-6 h-6 cursor-pointer transition-colors", showTerminal ? "text-blue-500" : "text-gray-500 hover:text-white")} 
            onClick={() => originalProject && setShowTerminal(!showTerminal)}
          />
          <Github 
            className="w-6 h-6 text-gray-500 hover:text-white cursor-pointer transition-colors" 
            onClick={() => setIsGithubOpen(true)}
          />
        </div>
        <Settings 
          className="w-6 h-6 text-gray-500 hover:text-white cursor-pointer transition-colors" 
          onClick={() => setIsSettingsOpen(true)}
        />
      </div>

      {/* Main Content */}
      <main className="pl-12 flex flex-col h-screen">
        {/* Header */}
        <header className="h-12 border-b border-[#30363d] bg-[#0d1117] flex items-center justify-between px-6 relative">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-400">Zip2Dev</span>
            <span className="text-xs text-gray-600">/</span>
            <span className="text-sm text-gray-200">Project Organizer</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-3 py-1 bg-[#21262d] rounded-md border border-[#30363d] text-xs">
              <Search className="w-3 h-3 text-gray-500" />
              <span className="text-gray-500">Search files...</span>
            </div>
            <div className="relative">
              <button 
                className={cn("p-1.5 hover:bg-[#21262d] rounded-md transition-colors", isMenuOpen && "bg-[#21262d]")}
                onClick={() => setIsMenuOpen(!isMenuOpen)}
              >
                <Menu className="w-4 h-4" />
              </button>
              
              <AnimatePresence>
                {isMenuOpen && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="absolute right-0 mt-2 w-48 bg-[#161b22] border border-[#30363d] rounded-lg shadow-2xl py-1 z-[60]"
                  >
                    <button 
                      className="w-full text-left px-4 py-2 text-sm hover:bg-[#21262d] transition-colors flex items-center gap-2"
                      onClick={reset}
                    >
                      <RefreshCw className="w-4 h-4" /> New Project
                    </button>
                    <button 
                      className="w-full text-left px-4 py-2 text-sm hover:bg-[#21262d] transition-colors flex items-center gap-2"
                      onClick={() => setIsSettingsOpen(true)}
                    >
                      <Settings className="w-4 h-4" /> Settings
                    </button>
                    <div className="border-t border-[#30363d] my-1" />
                    <button 
                      className="w-full text-left px-4 py-2 text-sm hover:bg-[#21262d] transition-colors flex items-center gap-2"
                      onClick={() => setIsGithubOpen(true)}
                    >
                      <Github className="w-4 h-4" /> About Zip2Dev
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-hidden p-6 flex flex-col gap-4">
          <AnimatePresence mode="wait">
            {!originalProject ? (
              <motion.div 
                key="upload"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="h-full flex flex-col items-center justify-center"
              >
                <div className="max-w-2xl w-full text-center space-y-8">
                  <div className="space-y-4">
                    <h1 className="text-4xl font-bold text-white tracking-tight">
                      Transform Messy Projects into <span className="text-blue-500">Dev-Ready</span> Code
                    </h1>
                    <p className="text-gray-400 text-lg">
                      Upload your disorganized ZIP file. We'll analyze, clean, and restructure it using professional best practices for VS Code.
                    </p>
                  </div>

                  <div 
                    onDragEnter={() => setDragActive(true)}
                    onDragLeave={() => setDragActive(false)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={onDrop}
                    className={cn(
                      "relative group cursor-pointer border-2 border-dashed rounded-2xl p-12 transition-all duration-300",
                      dragActive 
                        ? "border-blue-500 bg-blue-500/5 scale-[1.02]" 
                        : "border-[#30363d] hover:border-gray-500 hover:bg-white/5"
                    )}
                  >
                    <input 
                      type="file" 
                      className="absolute inset-0 opacity-0 cursor-pointer" 
                      accept=".zip"
                      onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
                    />
                    <div className="flex flex-col items-center gap-4">
                      <div className="w-16 h-16 bg-[#21262d] rounded-full flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                        <Upload className="w-8 h-8 text-blue-500" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-xl font-semibold text-white">Drop your ZIP here</p>
                        <p className="text-sm text-gray-500">or click to browse from your computer</p>
                      </div>
                      <div className="flex items-center gap-4 pt-4">
                        <div className="flex items-center gap-1.5 text-xs text-gray-500">
                          <CheckCircle2 className="w-3 h-3 text-green-500" />
                          Auto-restructuring
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-gray-500">
                          <CheckCircle2 className="w-3 h-3 text-green-500" />
                          Junk removal
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-gray-500">
                          <CheckCircle2 className="w-3 h-3 text-green-500" />
                          VS Code Ready
                        </div>
                      </div>
                    </div>
                  </div>

                  {error && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex items-center gap-2 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm"
                    >
                      <AlertCircle className="w-4 h-4" />
                      {error}
                    </motion.div>
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div 
                key="preview"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="h-full flex flex-col gap-6"
              >
                {/* Stats Bar */}
                <div className="flex items-center justify-between bg-[#161b22] p-4 rounded-xl border border-[#30363d]">
                  <div className="flex items-center gap-8">
                    <div className="flex flex-col">
                      <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Language</span>
                      <span className="text-sm font-semibold text-white capitalize">{organizedProject?.language || "Detecting..."}</span>
                    </div>
                    {organizedProject?.framework && (
                      <div className="flex flex-col">
                        <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Framework</span>
                        <span className="text-sm font-semibold text-white">{organizedProject.framework}</span>
                      </div>
                    )}
                    <div className="flex flex-col">
                      <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Summary</span>
                      <div className="flex items-center gap-3 text-xs">
                        <span className="text-blue-400">{summary?.moved} moved</span>
                        <span className="text-red-400">{summary?.removed} cleaned</span>
                      </div>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Status</span>
                      <div className="flex items-center gap-1.5 text-green-500 text-sm font-semibold">
                        <CheckCircle2 className="w-4 h-4" />
                        Optimized
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button 
                      onClick={reset}
                      className="flex items-center gap-2 px-4 py-2 bg-[#21262d] hover:bg-[#30363d] rounded-lg text-sm font-medium transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                      Discard
                    </button>
                    <button 
                      onClick={handleDownload}
                      className="flex items-center gap-2 px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-semibold shadow-lg shadow-blue-500/20 transition-all active:scale-95"
                    >
                      <Download className="w-4 h-4" />
                      Download Dev-Ready ZIP
                    </button>
                  </div>
                </div>

                {/* Comparison Grid */}
                <div className="flex-1 grid grid-cols-2 gap-6 min-h-0">
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between px-2">
                      <h3 className="text-sm font-medium text-gray-400 flex items-center gap-2">
                        <Folder className="w-4 h-4" />
                        Original Structure
                      </h3>
                    </div>
                    <FileTree files={originalProject.files} title="Input" />
                  </div>
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between px-2">
                      <h3 className="text-sm font-medium text-blue-400 flex items-center gap-2">
                        <RefreshCw className="w-4 h-4" />
                        Organized Structure
                      </h3>
                      <span className="text-[10px] bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded-full border border-blue-500/20 font-bold uppercase">Recommended</span>
                    </div>
                    <FileTree files={organizedProject?.files || []} title="Output" />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Terminal / Console View */}
          <AnimatePresence>
            {showTerminal && originalProject && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 200, opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="bg-[#161b22] border border-[#30363d] rounded-xl overflow-hidden flex flex-col"
              >
                <div className="flex items-center justify-between px-4 py-2 border-b border-[#30363d] bg-[#0d1117]">
                  <div className="flex items-center gap-4 text-xs font-medium">
                    <button className="text-white border-b border-blue-500 pb-0.5">OUTPUT</button>
                    <button className="text-gray-500 hover:text-gray-300">TERMINAL</button>
                    <button className="text-gray-500 hover:text-gray-300">DEBUG CONSOLE</button>
                  </div>
                  <button onClick={() => setShowTerminal(false)}>
                    <X className="w-4 h-4 text-gray-500 hover:text-white" />
                  </button>
                </div>
                <div className="flex-1 p-4 font-mono text-xs text-gray-400 overflow-y-auto space-y-1">
                  <p className="text-blue-400">[info] Initializing Zip2Dev reorganization engine...</p>
                  <p className="text-green-400">[success] ZIP file extracted successfully.</p>
                  <p>[process] Analyzing project structure: {organizedProject?.language} detected.</p>
                  <p>[process] Applying {autoClean ? 'aggressive' : 'standard'} cleaning rules...</p>
                  {getChangesSummary() && getChangesSummary()!.moved > 0 && (
                    <p className="text-yellow-400">[info] Reorganized {getChangesSummary()!.moved} files into professional directories.</p>
                  )}
                  {getChangesSummary() && getChangesSummary()!.removed > 0 && (
                    <p className="text-red-400">[info] Removed {getChangesSummary()!.removed} junk files.</p>
                  )}
                  <p className="text-blue-400">[info] VS Code configuration files generated.</p>
                  <p className="text-green-400">[done] Project is ready for development.</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Status Bar */}
        <footer className="h-6 bg-[#007acc] text-white flex items-center justify-between px-3 text-[11px]">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1 hover:bg-white/10 px-1 cursor-pointer">
              <RefreshCw className="w-3 h-3" />
              <span>Ready</span>
            </div>
            <div className="flex items-center gap-1 hover:bg-white/10 px-1 cursor-pointer">
              <AlertCircle className="w-3 h-3" />
              <span>0 Errors</span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span>UTF-8</span>
            <span>TypeScript JSX</span>
            <span>Prettier</span>
          </div>
        </footer>
      </main>

      {/* Loading Overlay */}
      <AnimatePresence>
        {isProcessing && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#0d1117]/80 backdrop-blur-sm z-[100] flex flex-col items-center justify-center gap-4"
          >
            <div className="w-12 h-12 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin" />
            <div className="text-center">
              <p className="text-lg font-semibold text-white">Analyzing Project...</p>
              <p className="text-sm text-gray-500">Detecting languages and re-structuring files</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Settings Modal */}
      <AnimatePresence>
        {isSettingsOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
            onClick={() => setIsSettingsOpen(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-[#30363d] flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                  <Settings className="w-5 h-5 text-blue-500" />
                  Settings
                </h2>
                <button onClick={() => setIsSettingsOpen(false)} className="text-gray-500 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-white">Auto-Clean Junk</p>
                    <p className="text-xs text-gray-500">Remove .DS_Store, __MACOSX, etc.</p>
                  </div>
                  <button 
                    onClick={() => setAutoClean(!autoClean)}
                    className={cn(
                      "w-10 h-5 rounded-full transition-colors relative",
                      autoClean ? "bg-blue-600" : "bg-[#30363d]"
                    )}
                  >
                    <div className={cn("absolute top-1 w-3 h-3 bg-white rounded-full transition-all", autoClean ? "right-1" : "left-1")} />
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-white">Standardize Names</p>
                    <p className="text-xs text-gray-500">Convert filenames to kebab-case</p>
                  </div>
                  <button 
                    onClick={() => setStandardizeNames(!standardizeNames)}
                    className={cn(
                      "w-10 h-5 rounded-full transition-colors relative",
                      standardizeNames ? "bg-blue-600" : "bg-[#30363d]"
                    )}
                  >
                    <div className={cn("absolute top-1 w-3 h-3 bg-white rounded-full transition-all", standardizeNames ? "right-1" : "left-1")} />
                  </button>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">Theme</p>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="aspect-video bg-[#0d1117] border-2 border-blue-600 rounded-lg flex items-center justify-center text-[10px] font-bold">Dark</div>
                    <div className="aspect-video bg-white border border-[#30363d] rounded-lg flex items-center justify-center text-[10px] font-bold text-black opacity-50 cursor-not-allowed">Light</div>
                    <div className="aspect-video bg-blue-900 border border-[#30363d] rounded-lg flex items-center justify-center text-[10px] font-bold opacity-50 cursor-not-allowed">Ocean</div>
                  </div>
                </div>
              </div>
              <div className="px-6 py-4 bg-[#0d1117] border-t border-[#30363d] flex justify-end">
                <button 
                  onClick={() => setIsSettingsOpen(false)}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-semibold transition-colors"
                >
                  Save Changes
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* GitHub/About Modal */}
      <AnimatePresence>
        {isGithubOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
            onClick={() => setIsGithubOpen(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl p-8 text-center space-y-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-20 h-20 bg-[#21262d] rounded-full flex items-center justify-center mx-auto">
                <Github className="w-10 h-10 text-white" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-bold text-white tracking-tight">Zip2Dev v1.0.0</h2>
                <p className="text-gray-400">The intelligent project restructurer for modern developers.</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-[#0d1117] rounded-xl border border-[#30363d]">
                  <p className="text-xl font-bold text-white">100%</p>
                  <p className="text-xs text-gray-500">Client Side</p>
                </div>
                <div className="p-4 bg-[#0d1117] rounded-xl border border-[#30363d]">
                  <p className="text-xl font-bold text-white">Fast</p>
                  <p className="text-xs text-gray-500">Processing</p>
                </div>
              </div>
              <button 
                onClick={() => window.open("https://github.com", "_blank")}
                className="w-full py-3 bg-white text-black rounded-xl font-bold hover:bg-gray-200 transition-colors flex items-center justify-center gap-2"
              >
                <Github className="w-5 h-5" />
                Star on GitHub
              </button>
              <button 
                onClick={() => setIsGithubOpen(false)}
                className="text-sm text-gray-500 hover:text-white transition-colors"
              >
                Close
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #333;
          border: 2px solid #1e1e1e;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #444;
        }
      `}</style>
    </div>
  );
}
