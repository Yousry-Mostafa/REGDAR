'use client';

import { useState } from 'react';
import { useDocuments, useDeleteDocument } from '@/hooks/use-documents';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import LoadingSpinner from '@/components/shared/loading-spinner';
import EmptyState from '@/components/shared/empty-state';
import DocumentUpload from '@/components/documents/document-upload';
import { FileUp, FileText, Search, Trash2, Eye } from 'lucide-react';
import { formatBytes, formatDate } from '@/lib/utils';
import { DOCUMENT_TYPES } from '@/lib/constants';
import Link from 'next/link';

export default function DocumentsPage() {
  const [page, setPage] = useState<number>(1);
  const [search, setSearch] = useState<string>(
    '',
  );
  const [type, setType] = useState<string>('');
  const [isUploadOpen, setIsUploadOpen] = useState<boolean>(false);

  const { data: documentsData, isLoading, refetch } = useDocuments({
    page,
    limit: 20,
    type: type || undefined,
    search: search || undefined,
  });

  const deleteMutation = useDeleteDocument();

  const handleDelete = async (id: string) => {
    if (
      confirm(
        'Are you sure you want to delete this document? This will remove the file from our storage.',
      )
    ) {
      try {
        await deleteMutation.mutateAsync(id);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const docs = documentsData?.data || [];
  const meta = documentsData?.meta || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Internal Documents
          </h1>
          <p className="text-muted mt-1">
            Manage your company's privacy policies, customer contracts, SOPs,
            and employee procedures.
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => setIsUploadOpen(true)}
          className="inline-flex items-center"
        >
          <FileUp className="w-4 h-4 mr-2" /> Upload Document
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-center bg-card border border-border p-4 rounded-lg">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted" />
          <input
            type="text"
            placeholder="Search documents by name..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full bg-slate-900 border border-border rounded-md pl-10 pr-4 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-accent placeholder:text-muted"
          />
        </div>

        <div className="w-full sm:w-48">
          <select
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
            className="w-full bg-slate-900 border border-border rounded-md px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
          >
            <option value="">All Types</option>
            {DOCUMENT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isLoading ? (
        <LoadingSpinner size="lg" />
      ) : docs.length > 0 ? (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-slate-900/40 text-xs uppercase tracking-wider text-muted">
                  <th className="px-6 py-4 font-semibold">Document Name</th>
                  <th className="px-6 py-4 font-semibold">Type</th>
                  <th className="px-6 py-4 font-semibold">Uploaded Date</th>
                  <th className="px-6 py-4 font-semibold text-center">
                    Extraction Status
                  </th>
                  <th className="px-6 py-4 font-semibold text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {docs.map((doc: any) => (
                  <tr key={doc.id} className="hover:bg-slate-900/20">
                    <td className="px-6 py-4 font-medium text-foreground">
                      <Link
                        href={`/documents/${doc.id}`}
                        className="hover:text-accent font-semibold transition truncate block max-w-xs md:max-w-md"
                      >
                        {doc.name}
                      </Link>
                      <span className="text-xs text-muted block mt-0.5">
                        {formatBytes(doc.fileSize)}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-muted capitalize font-medium">
                      {doc.type}
                    </td>
                    <td className="px-6 py-4 text-muted">
                      {formatDate(doc.createdAt)}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <Badge
                        variant={
                          doc.extractionStatus === 'completed'
                            ? 'success'
                            : doc.extractionStatus === 'failed'
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {doc.extractionStatus}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <Link href={`/documents/${doc.id}`}>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="inline-flex items-center text-xs"
                        >
                          <Eye className="w-3.5 h-3.5 mr-1" /> View
                        </Button>
                      </Link>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(doc.id)}
                        disabled={deleteMutation.isPending}
                        className="inline-flex items-center text-xs text-danger hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {meta.totalPages > 1 && (
            <div className="flex items-center justify-between px-6 py-4 border-t border-border bg-slate-900/10">
              <span className="text-xs text-muted">
                Showing Page{' '}
                <span className="font-semibold text-foreground">
                  {meta.page}
                </span>{' '}
                of{' '}
                <span className="font-semibold text-foreground">
                  {meta.totalPages}
                </span>
              </span>
              <div className="flex space-x-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setPage((p) => Math.min(meta.totalPages, p + 1))
                  }
                  disabled={page === meta.totalPages}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <EmptyState
          title="No documents found"
          description="Get started by uploading your policies, SOPs or contracts to analyze regulatory alignment."
          icon={<FileText className="w-12 h-12 text-muted" />}
          action={
            <Button variant="primary" onClick={() => setIsUploadOpen(true)}>
              <FileUp className="w-4 h-4 mr-2" /> Upload your first document
            </Button>
          }
        />
      )}

      {isUploadOpen && (
        <DocumentUpload
          onClose={() => setIsUploadOpen(false)}
          onSuccess={() => {
            setPage(1);
            refetch();
          }}
        />
      )}
    </div>
  );
}
