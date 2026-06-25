'use client';

import { useCallback, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Upload, FileText, X, CheckCircle2 } from 'lucide-react';

interface UploadedFile {
  name: string;
  size: number;
  status: 'pending' | 'done';
}

interface StepUploadProps {
  onNext: (data: { files: string[] }) => void;
  onBack: () => void;
}

export function StepUpload({ onNext, onBack }: StepUploadProps) {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [dragging, setDragging] = useState(false);

  const addFiles = useCallback((fileList: FileList | null) => {
    if (!fileList) return;
    const newFiles: UploadedFile[] = Array.from(fileList).map((f) => ({
      name: f.name,
      size: f.size,
      status: 'done',
    }));
    setFiles((prev) => [...prev, ...newFiles]);
  }, []);

  const remove = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const onDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDragging(false);
      addFiles(e.dataTransfer.files);
    },
    [addFiles]
  );

  function formatBytes(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Upload Your Policies</h2>
        <p className="text-slate-400 mt-1 text-sm">
          Upload existing policy or procedure documents so Regdar can map them against your selected regulations.
          This step is optional.
        </p>
      </div>

      {/* Drop zone */}
      <div
        id="onboarding-upload-zone"
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`relative flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-10 text-center transition-all cursor-pointer
          ${dragging ? 'border-blue-500 bg-blue-600/10' : 'border-slate-700 hover:border-slate-500 bg-slate-800/30'}`}
        onClick={() => document.getElementById('onboarding-file-input')?.click()}
      >
        <Upload className={`w-8 h-8 ${dragging ? 'text-blue-400' : 'text-slate-500'}`} />
        <div>
          <p className="text-sm text-slate-300 font-medium">Drop files here, or <span className="text-blue-400">browse</span></p>
          <p className="text-xs text-slate-500 mt-1">PDF, DOCX, TXT — up to 50 MB each</p>
        </div>
        <input
          id="onboarding-file-input"
          type="file"
          multiple
          accept=".pdf,.docx,.txt"
          className="hidden"
          onChange={(e) => addFiles(e.target.files)}
        />
      </div>

      {/* File list */}
      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-3 rounded-lg bg-slate-800 px-4 py-3">
              <FileText className="w-4 h-4 text-blue-400 flex-shrink-0" />
              <span className="flex-1 text-sm text-slate-200 truncate">{f.name}</span>
              <span className="text-xs text-slate-500 flex-shrink-0">{formatBytes(f.size)}</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <button
                onClick={() => remove(i)}
                className="text-slate-500 hover:text-red-400 transition-colors ml-1"
                aria-label={`Remove ${f.name}`}
              >
                <X className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-3 pt-2">
        <Button
          variant="outline"
          onClick={onBack}
          className="flex-1 border-slate-700 text-slate-300 hover:bg-slate-800"
        >
          ← Back
        </Button>
        <Button
          onClick={() => onNext({ files: files.map((f) => f.name) })}
          className="flex-1 bg-blue-600 hover:bg-blue-500 text-white"
        >
          {files.length > 0 ? `Continue with ${files.length} file${files.length > 1 ? 's' : ''}` : 'Skip for now'} →
        </Button>
      </div>
    </div>
  );
}
