import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import * as XLSX from 'xlsx';
import { 
  FileJson, 
  FileSpreadsheet, 
  Download, 
  Upload, 
  X, 
  CheckCircle2, 
  AlertCircle,
  ArrowRight,
  Info
} from 'lucide-react';

export default function App() {
  const [jsonData, setJsonData] = useState<any[] | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  /**
   * Deeply flattens an object into a single level with dot notation keys.
   */
  const flatten = (obj: any, prefix = ''): any => {
    return Object.keys(obj).reduce((acc: any, k: string) => {
      const pre = prefix.length ? prefix + '.' : '';
      if (
        typeof obj[k] === 'object' && 
        obj[k] !== null && 
        !Array.isArray(obj[k]) && 
        Object.keys(obj[k]).length > 0
      ) {
        Object.assign(acc, flatten(obj[k], pre + k));
      } else if (Array.isArray(obj[k])) {
        acc[pre + k] = obj[k].map((item: any) => 
          typeof item === 'object' ? JSON.stringify(item) : item
        ).join(', ');
      } else {
        acc[pre + k] = obj[k];
      }
      return acc;
    }, {});
  };

  /**
   * Unrolls nested structures to create denormalized rows.
   * It identifies "containers" (objects with nested arrays/objects) 
   * and "records" (leaf objects or arrays of objects).
   */
  const unroll = (obj: any, context: any = {}): any[] => {
    if (Array.isArray(obj)) {
      if (obj.length === 0) return [];
      
      // Check if it's an array of primitives
      const isPrimitiveArray = obj.every(item => typeof item !== 'object' || item === null);
      if (isPrimitiveArray) {
        return [{ ...context, value: obj.join(', ') }];
      }

      // Otherwise, unroll each item in the array
      return obj.flatMap(item => unroll(item, context));
    } 
    
    if (typeof obj === 'object' && obj !== null) {
      const keys = Object.keys(obj);
      const primitives: any = {};
      const nested: { key: string, value: any }[] = [];

      keys.forEach(key => {
        const value = obj[key];
        if (typeof value === 'object' && value !== null) {
          nested.push({ key, value });
        } else {
          primitives[key] = value;
        }
      });

      // If there's nothing nested, this is a leaf record
      if (nested.length === 0) {
        return [{ ...context, ...primitives }];
      }

      // If there are nested items, we need to decide if we unroll them
      // We unroll if the nested items are arrays or objects that contain further data
      const results = nested.flatMap(item => {
        const newContext = { ...context, ...primitives };
        
        // If the key is descriptive (not a number), add it as a context column
        if (isNaN(Number(item.key))) {
          // Find next available context slot or use the key name if it's unique
          const contextKey = primitives[item.key] !== undefined ? `parent_${item.key}` : item.key;
          newContext[contextKey] = item.key;
        }
        
        return unroll(item.value, newContext);
      });

      // If unrolling produced no results (e.g. all nested were empty), 
      // return the primitives we found at this level
      return results.length > 0 ? results : [{ ...context, ...primitives }];
    }

    // Fallback for primitives
    return [{ ...context, value: obj }];
  };

  const processFile = (file: File) => {
    if (file.type !== 'application/json' && !file.name.endsWith('.json')) {
      setError('Format de fichier non supporté. Veuillez utiliser un fichier .json');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const parsed = JSON.parse(content);
        
        // 1. Unroll the structure to create rows
        let rows = unroll(parsed);
        
        // 2. Flatten any remaining nested objects within the rows
        rows = rows.map(row => flatten(row));

        if (rows.length === 0) {
          setError('Aucune donnée exploitable trouvée dans le fichier.');
          return;
        }

        setJsonData(rows);
        setFileName(file.name.replace('.json', ''));
        setError(null);
      } catch (err) {
        setError('Erreur de lecture du JSON. Vérifiez la syntaxe du fichier.');
      }
    };
    reader.readAsText(file);
  };

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }, []);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleExport = () => {
    if (!jsonData) return;

    const worksheet = XLSX.utils.json_to_sheet(jsonData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Converted Data");
    
    XLSX.writeFile(workbook, `${fileName || 'converted-data'}.xlsx`);
  };

  const reset = () => {
    setJsonData(null);
    setFileName('');
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] font-sans text-slate-900 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-8 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-200">
            <FileSpreadsheet className="text-white w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">JSON to Excel Pro</h1>
            <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">Instant Conversion Utility</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <a 
            href="https://github.com" 
            target="_blank" 
            rel="noopener noreferrer"
            className="text-sm font-medium text-slate-400 hover:text-slate-600 transition-colors"
          >
            Documentation
          </a>
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto w-full p-8 md:p-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          
          {/* Left Column: Instructions & Status */}
          <div className="lg:col-span-5 space-y-8">
            <div>
              <h2 className="text-3xl font-extrabold tracking-tight mb-4">Conversion Universelle.</h2>
              <p className="text-slate-500 leading-relaxed">
                Notre algorithme de dénormalisation récursive s'adapte à n'importe quelle structure JSON. Il identifie intelligemment les enregistrements et préserve le contexte hiérarchique en répétant les données parentes sur chaque ligne.
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex items-start gap-4">
                <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0 font-bold text-sm">1</div>
                <p className="text-sm text-slate-600 pt-1">Upload your <code className=".json">.json</code> file via drag & drop or selection.</p>
              </div>
              <div className="flex items-start gap-4">
                <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0 font-bold text-sm">2</div>
                <p className="text-sm text-slate-600 pt-1">Review the data preview and automatic column mapping.</p>
              </div>
              <div className="flex items-start gap-4">
                <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0 font-bold text-sm">3</div>
                <p className="text-sm text-slate-600 pt-1">Download your professionally formatted <code className=".xlsx">.xlsx</code> file.</p>
              </div>
            </div>

            <div className="p-6 bg-slate-100 rounded-2xl border border-slate-200">
              <div className="flex items-center gap-2 text-slate-600 mb-2">
                <Info className="w-4 h-4" />
                <span className="text-xs font-bold uppercase tracking-widest">Privacy Note</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                All processing happens locally in your browser. Your data never leaves your machine.
              </p>
            </div>
          </div>

          {/* Right Column: Converter UI */}
          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              {!jsonData ? (
                <motion.div
                  key="uploader"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={onDrop}
                  className={`relative group cursor-pointer rounded-3xl border-2 border-dashed transition-all duration-300 flex flex-col items-center justify-center p-12 min-h-[400px] ${
                    isDragging 
                      ? 'border-indigo-500 bg-indigo-50/50 scale-[1.02]' 
                      : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50/50'
                  }`}
                >
                  <input 
                    type="file" 
                    accept=".json" 
                    onChange={onFileChange}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                  
                  <div className="w-20 h-20 bg-indigo-50 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300">
                    <Upload className="text-indigo-600 w-10 h-10" />
                  </div>
                  
                  <h3 className="text-xl font-bold text-slate-800 mb-2">Drop your JSON here</h3>
                  <p className="text-slate-400 text-sm mb-8">or click to browse files</p>
                  
                  <div className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-full text-xs font-medium text-slate-500 shadow-sm">
                    <FileJson className="w-3 h-3" />
                    Support for Arrays & Objects
                  </div>

                  {error && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mt-8 flex items-center gap-2 text-red-500 text-sm font-medium bg-red-50 px-4 py-2 rounded-xl border border-red-100"
                    >
                      <AlertCircle className="w-4 h-4" />
                      {error}
                    </motion.div>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key="preview"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="bg-white rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/50 overflow-hidden"
                >
                  <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-green-50 rounded-xl flex items-center justify-center">
                        <CheckCircle2 className="text-green-600 w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-800">{fileName}.json</h3>
                        <p className="text-xs text-slate-500 font-medium">{jsonData.length} records detected</p>
                      </div>
                    </div>
                    <button 
                      onClick={reset}
                      className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-all"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="p-8">
                    <div className="bg-slate-900 rounded-2xl p-6 mb-8 max-h-[240px] overflow-auto custom-scrollbar">
                      <pre className="text-xs text-indigo-300 font-mono leading-relaxed">
                        {JSON.stringify(jsonData.slice(0, 3), null, 2)}
                        {jsonData.length > 3 && "\n\n// ... and more records"}
                      </pre>
                    </div>

                    <div className="flex flex-col gap-4">
                      <button 
                        onClick={handleExport}
                        className="w-full py-4 bg-indigo-600 text-white font-bold rounded-2xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200 flex items-center justify-center gap-3 group"
                      >
                        <Download className="w-5 h-5 group-hover:translate-y-0.5 transition-transform" />
                        Download Excel Spreadsheet
                      </button>
                      
                      <div className="flex items-center justify-center gap-2 text-slate-400 text-xs font-medium">
                        <FileSpreadsheet className="w-3 h-3" />
                        Formatted as .xlsx
                        <ArrowRight className="w-3 h-3" />
                        Ready for Excel, Sheets, Numbers
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="p-8 text-center border-t border-slate-100">
        <p className="text-slate-400 text-sm font-medium">
          Built with precision for the modern web.
        </p>
      </footer>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 8px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.1);
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.2);
        }
      `}</style>
    </div>
  );
}
