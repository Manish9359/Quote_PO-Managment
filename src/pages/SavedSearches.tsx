// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { savedSearchesApi } from '../api/endpoints';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { useToast } from '../context/ToastContext';
import { formatDate } from '../lib/utils';
import { Bookmark, Search, Trash2, ArrowRight } from 'lucide-react';

export const SavedSearches: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { success: toastSuccess, error: toastError } = useToast();

  const { data, isLoading } = useQuery({
    queryKey: ['saved-searches'],
    queryFn: () => savedSearchesApi.getSavedSearches(),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => savedSearchesApi.deleteSavedSearch(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['saved-searches'] });
      toastSuccess('Deleted', 'Saved search removed.');
    },
    onError: (err: any) => {
      toastError('Delete Failed', err.message);
    },
  });

  const searches = data?.searches || [];

  const handleExecute = (filters: Record<string, any>) => {
    const params = new URLSearchParams();
    const queryText = filters.keyword || filters.make || filters.instrumentType || '';
    if (queryText) params.set('q', String(queryText));
    if (filters.so) params.set('so', String(filters.so));
    const qs = params.toString();
    navigate(qs ? `/search?${qs}` : '/search');
  };

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-xl bg-surface-elevated border border-border shadow-md metallic-edge">
        <div className="space-y-1">
          <Badge variant="primary" size="sm">
            Query Template Repository
          </Badge>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            Saved Searches & Templates
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Frequently referenced quotation filters, instrument combinations, and vendor search queries.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          leftIcon={<Search className="w-4 h-4" />}
          onClick={() => navigate('/search')}
        >
          New Search
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading ? (
          <div className="col-span-full py-12 text-center text-muted-foreground">
            Loading saved searches...
          </div>
        ) : searches.length === 0 ? (
          <Card variant="glass" className="col-span-full py-16 text-center text-muted-foreground space-y-2">
            <Bookmark className="w-10 h-10 mx-auto text-muted-foreground/40" />
            <h3 className="text-base font-semibold text-foreground">No saved searches</h3>
            <p className="text-xs text-muted-foreground">
              Save your complex cascading filters from the Quotation Search page to access them quickly here.
            </p>
          </Card>
        ) : (
          searches.map(s => (
            <Card key={s.id} variant="glass" className="p-5 flex flex-col justify-between space-y-4 hover:border-primary/40 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Badge variant="neutral" size="sm">
                    {formatDate(s.createdAt)}
                  </Badge>
                  <button
                    onClick={() => deleteMutation.mutate(s.id)}
                    className="p-1 rounded-lg text-muted-foreground hover:text-rose-400 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    title="Delete Saved Search"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <h3 className="font-heading font-semibold text-base text-foreground leading-snug">
                  {s.name}
                </h3>

                <div className="p-3 rounded-xl bg-surface border border-border text-xs space-y-1">
                  {Object.entries(s.filters)
                    .filter(([, v]) => Boolean(v))
                    .map(([k, v]) => (
                      <div key={k} className="flex justify-between text-xs">
                        <span className="text-muted-foreground capitalize">{k}:</span>
                        <span className="font-semibold text-foreground truncate max-w-[150px]">{String(v)}</span>
                      </div>
                    ))}
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                className="w-full justify-between"
                rightIcon={<ArrowRight className="w-4 h-4" />}
                onClick={() => handleExecute(s.filters)}
              >
                Execute Query
              </Button>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};
