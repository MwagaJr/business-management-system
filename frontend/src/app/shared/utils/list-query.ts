import { Signal, computed, inject, linkedSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';
import { ActivatedRoute, Router } from '@angular/router';
import { QueryParams } from '@core/http/api';

export interface ListQueryConfig<F extends string> {
  /** Default sort, e.g. '-created_at'. Not written to the URL. */
  sort?: string;
  perPage?: number;
  /** Filter names, sent to the API as filter[name]. */
  filters?: readonly F[];
}

export interface ListQuery<F extends string> {
  page: Signal<number>;
  perPage: Signal<number>;
  sort: Signal<string>;
  sortActive: Signal<string>;
  sortDirection: Signal<'asc' | 'desc' | ''>;
  search: Signal<string>;
  filters: Signal<Record<F, string>>;
  activeFilterCount: Signal<number>;
  /** Query parameters for the API (page, per_page, sort, filter[...]). */
  params: Signal<QueryParams>;
  setSearch(value: string): void;
  setFilter(name: F, value: string | number | boolean | null): void;
  setSort(sort: Sort): void;
  setPage(event: PageEvent): void;
  reset(): void;
}

/**
 * List state (search, filters, sort, page) that lives in the URL query string, so a
 * filtered view can be bookmarked or shared and the back button restores it.
 * Must be called in an injection context (a component field initialiser).
 */
export function injectListQuery<F extends string = never>(config: ListQueryConfig<F> = {}): ListQuery<F> {
  const route = inject(ActivatedRoute);
  const router = inject(Router);
  const query = toSignal(route.queryParamMap, { initialValue: route.snapshot.queryParamMap });
  const filterNames = config.filters ?? [];

  const page = computed(() => Math.max(1, Number(query().get('page')) || 1));
  const perPage = computed(() => Number(query().get('per_page')) || config.perPage || 25);
  const sort = computed(() => query().get('sort') ?? config.sort ?? '');
  const search = computed(() => query().get('search') ?? '');
  const filters = computed(
    () => Object.fromEntries(filterNames.map((name) => [name, query().get(name) ?? ''])) as Record<F, string>,
  );

  const navigate = (changes: Record<string, string | number | null>, resetPage = true) =>
    void router.navigate([], {
      relativeTo: route,
      queryParams: resetPage ? { ...changes, page: null } : changes,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });

  return {
    page,
    perPage,
    sort,
    sortActive: computed(() => sort().replace(/^-/, '')),
    sortDirection: computed(() => (sort() ? (sort().startsWith('-') ? 'desc' : 'asc') : '')),
    search,
    filters,
    activeFilterCount: computed(() => Object.values<string>(filters()).filter(Boolean).length),
    params: computed(() => {
      const params: QueryParams = { page: page(), per_page: perPage() };
      if (sort()) params['sort'] = sort();
      if (search()) params['filter[search]'] = search();
      for (const [name, value] of Object.entries<string>(filters())) {
        if (value !== '') params[`filter[${name}]`] = value;
      }
      return params;
    }),
    setSearch: (value) => navigate({ search: value.trim() || null }),
    setFilter: (name, value) => navigate({ [name]: value === null || value === '' ? null : String(value) }),
    setSort: ({ active, direction }) =>
      navigate({ sort: direction ? (direction === 'desc' ? `-${active}` : active) : null }),
    setPage: ({ pageIndex, pageSize }) =>
      navigate({ page: pageIndex + 1 === 1 ? null : pageIndex + 1, per_page: pageSize === (config.perPage ?? 25) ? null : pageSize }, false),
    reset: () =>
      navigate(Object.fromEntries([...filterNames, 'search', 'sort'].map((name) => [name, null]))),
  };
}

/**
 * The resource's latest successful value, kept while a new request loads, so tables keep
 * showing the previous page (dimmed) instead of flashing a skeleton on every sort or page change.
 */
export function latestValue<T>(resource: { hasValue(): boolean; value(): T }): Signal<T | undefined> {
  return linkedSignal<T | undefined, T | undefined>({
    source: () => (resource.hasValue() ? resource.value() : undefined),
    computation: (next, previous) => next ?? previous?.value,
  });
}
