import { useState, type ReactNode } from 'react';
import {
    flexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
    type SortingState,
    type ColumnDef,
    type ColumnFiltersState,
} from '@tanstack/react-table';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { cn } from '../../lib/utils';
import { ChevronLeft, ChevronRight, Search, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';

export interface ServerPaginationProps {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    onPageChange: (page: number) => void;
}

interface DataGridProps<TData, TValue> {
    columns: ColumnDef<TData, TValue>[];
    data: TData[];
    searchKey?: string;
    onRowClick?: (row: TData) => void;
    renderMobileCard?: (row: TData) => ReactNode;
    serverPagination?: ServerPaginationProps;
    isLoading?: boolean;
}

const hideBelowClassMap: Record<'sm' | 'md' | 'lg', string> = {
    sm: 'hidden sm:table-cell',
    md: 'hidden md:table-cell',
    lg: 'hidden lg:table-cell',
};

export function DataGrid<TData, TValue>({
    columns,
    data,
    searchKey,
    onRowClick,
    renderMobileCard,
    serverPagination,
    isLoading = false,
}: DataGridProps<TData, TValue>) {
    const [sorting, setSorting] = useState<SortingState>([]);
    const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
    const isServerPaginated = Boolean(serverPagination);

    // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Table useReactTable kütüphanesi React Compiler ile uyumsuz
    const table = useReactTable({
        data,
        columns,
        getCoreRowModel: getCoreRowModel(),
        ...(isServerPaginated
            ? {
                  manualPagination: true,
                  pageCount: Math.max(1, serverPagination?.totalPages ?? 1),
              }
            : {
                  getPaginationRowModel: getPaginationRowModel(),
              }),
        onSortingChange: setSorting,
        getSortedRowModel: getSortedRowModel(),
        onColumnFiltersChange: setColumnFilters,
        getFilteredRowModel: getFilteredRowModel(),
        state: {
            sorting,
            columnFilters,
            ...(serverPagination
                ? {
                      pagination: {
                          pageIndex: Math.max(0, serverPagination.page - 1),
                          pageSize: serverPagination.limit,
                      },
                  }
                : {}),
        },
    });

    const rows = table.getRowModel().rows;
    const totalFiltered = serverPagination
        ? serverPagination.total
        : table.getFilteredRowModel().rows.length;
    const totalSelected = table.getFilteredSelectedRowModel().rows.length;
    const pageCount = serverPagination
        ? Math.max(1, serverPagination.totalPages)
        : Math.max(1, table.getPageCount());
    const currentPage = serverPagination
        ? serverPagination.page
        : table.getState().pagination.pageIndex + 1;
    const canPreviousPage = serverPagination
        ? serverPagination.page > 1 && !isLoading
        : table.getCanPreviousPage();
    const canNextPage = serverPagination
        ? serverPagination.page < pageCount && !isLoading
        : table.getCanNextPage();

    const handlePreviousPage = () => {
        if (serverPagination) {
            if (serverPagination.page > 1) {
                serverPagination.onPageChange(serverPagination.page - 1);
            }
            return;
        }
        table.previousPage();
    };

    const handleNextPage = () => {
        if (serverPagination) {
            if (serverPagination.page < pageCount) {
                serverPagination.onPageChange(serverPagination.page + 1);
            }
            return;
        }
        table.nextPage();
    };

    return (
        <div className="space-y-4">
            {searchKey && (
                <div className="flex items-center">
                    <div className="w-full sm:max-w-sm">
                        <Input
                            icon={<Search className="h-4 w-4 text-zinc-500" />}
                            placeholder="Ara..."
                            value={(table.getColumn(searchKey)?.getFilterValue() as string) ?? ''}
                            onChange={(event) =>
                                table.getColumn(searchKey)?.setFilterValue(event.target.value)
                            }
                        />
                    </div>
                </div>
            )}

            {renderMobileCard && (
                <div
                    className={cn(
                        'md:hidden flex flex-col gap-3 motion-safe:transition-opacity',
                        isLoading && 'opacity-60',
                    )}
                >
                    {rows.length ? (
                        rows.map((row) => (
                            <div
                                key={row.id}
                                data-state={row.getIsSelected() && 'selected'}
                                onClick={() => onRowClick?.(row.original)}
                                className={cn(
                                    'bg-surface rounded-xl border border-zinc-200/80 p-4 shadow-sm motion-safe:transition-colors',
                                    onRowClick && 'cursor-pointer hover:border-zinc-300 active:bg-zinc-50',
                                )}
                            >
                                {renderMobileCard(row.original)}
                            </div>
                        ))
                    ) : (
                        <div className="bg-surface rounded-xl border border-zinc-200/80 p-8 text-center text-sm text-zinc-500 shadow-sm">
                            Kayıt bulunamadı.
                        </div>
                    )}
                </div>
            )}

            <div
                className={cn(
                    'rounded-xl border border-zinc-200 bg-white overflow-hidden motion-safe:transition-opacity',
                    renderMobileCard && 'hidden md:block',
                    isLoading && 'opacity-60',
                )}
            >
                <div className="overflow-x-auto">
                    <table className="min-w-full w-full text-sm text-left">
                        <thead className="bg-zinc-50 text-zinc-700 font-medium border-b border-zinc-200">
                            {table.getHeaderGroups().map((headerGroup) => (
                                <tr key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => {
                                        const hideBelow = header.column.columnDef.meta?.hideBelow;
                                        return (
                                            <th
                                                key={header.id}
                                                className={cn(
                                                    'px-3 py-3 sm:p-4 align-middle [&:has([role=checkbox])]:pr-0',
                                                    hideBelow && hideBelowClassMap[hideBelow],
                                                )}
                                            >
                                                {header.isPlaceholder ? null : (
                                                    <div
                                                        className={cn(
                                                            'flex items-center gap-2',
                                                            header.column.getCanSort() &&
                                                                'cursor-pointer select-none hover:text-zinc-900',
                                                        )}
                                                        onClick={header.column.getToggleSortingHandler()}
                                                        title={
                                                            header.column.getCanSort()
                                                                ? header.column.getNextSortingOrder() === 'asc'
                                                                    ? 'Artan şekilde sırala'
                                                                    : header.column.getNextSortingOrder() === 'desc'
                                                                        ? 'Azalan şekilde sırala'
                                                                        : 'Sıralamayı temizle'
                                                                : undefined
                                                        }
                                                    >
                                                        {flexRender(
                                                            header.column.columnDef.header,
                                                            header.getContext(),
                                                        )}
                                                        {header.column.getCanSort() && (
                                                            <span className="shrink-0 text-zinc-400">
                                                                {{
                                                                    asc: <ArrowUp className="h-3.5 w-3.5 text-zinc-900" />,
                                                                    desc: <ArrowDown className="h-3.5 w-3.5 text-zinc-900" />,
                                                                }[header.column.getIsSorted() as string] ?? (
                                                                    <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                                                                )}
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </th>
                                        );
                                    })}
                                </tr>
                            ))}
                        </thead>
                        <tbody>
                            {rows.length ? (
                                rows.map((row) => (
                                    <tr
                                        key={row.id}
                                        data-state={row.getIsSelected() && 'selected'}
                                        className={cn(
                                            'group border-b border-zinc-100 motion-safe:transition-colors hover:bg-zinc-50/50 data-[state=selected]:bg-zinc-50',
                                            onRowClick && 'cursor-pointer',
                                        )}
                                        onClick={() => onRowClick?.(row.original)}
                                    >
                                        {row.getVisibleCells().map((cell) => {
                                            const hideBelow = cell.column.columnDef.meta?.hideBelow;
                                            return (
                                                <td
                                                    key={cell.id}
                                                    className={cn(
                                                        'px-3 py-3 sm:p-4 align-middle [&:has([role=checkbox])]:pr-0',
                                                        hideBelow && hideBelowClassMap[hideBelow],
                                                    )}
                                                >
                                                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={columns.length} className="h-24 text-center text-zinc-500">
                                        Kayıt bulunamadı.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-sm text-zinc-500">
                    {totalSelected > 0
                        ? `${totalFiltered} kayıttan ${totalSelected} seçili`
                        : `Toplam ${totalFiltered} kayıt`}
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="text-xs font-medium text-zinc-500 tabular-nums">
                        <span className="sr-only sm:not-sr-only">Sayfa </span>
                        {currentPage} / {pageCount}
                    </span>
                    <div className="flex items-center gap-2">
                        <Button
                            variant="secondary"
                            size="sm"
                            className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 px-0 sm:px-3"
                            onClick={handlePreviousPage}
                            disabled={!canPreviousPage}
                            aria-label="Önceki sayfa"
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <Button
                            variant="secondary"
                            size="sm"
                            className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 px-0 sm:px-3"
                            onClick={handleNextPage}
                            disabled={!canNextPage}
                            aria-label="Sonraki sayfa"
                        >
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
