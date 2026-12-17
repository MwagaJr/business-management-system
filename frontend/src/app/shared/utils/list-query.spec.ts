import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { injectListQuery, latestValue } from './list-query';

@Component({ template: '' })
class ListPage {
  readonly q = injectListQuery({ sort: '-transaction_date', perPage: 25, filters: ['type', 'category_id'] as const });
}

describe('injectListQuery (list state in the URL)', () => {
  let harness: RouterTestingHarness;
  let router: Router;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'transactions', component: ListPage }])] });
    harness = await RouterTestingHarness.create();
    router = TestBed.inject(Router);
  });

  async function open(url: string) {
    const page = await harness.navigateByUrl(url, ListPage);
    return page.q;
  }

  const settle = async () => {
    await harness.fixture.whenStable();
    return router.url;
  };

  it('builds API parameters from the URL, with defaults', async () => {
    const q = await open('/transactions');
    expect(q.params()).toEqual({ page: 1, per_page: 25, sort: '-transaction_date' });
    expect(q.sortActive()).toBe('transaction_date');
    expect(q.sortDirection()).toBe('desc');
  });

  it('restores a bookmarked view: page, sort, search and filters', async () => {
    const q = await open('/transactions?page=3&per_page=50&sort=amount&search=invoice&type=income');
    expect(q.params()).toEqual({
      page: 3,
      per_page: 50,
      sort: 'amount',
      'filter[search]': 'invoice',
      'filter[type]': 'income',
    });
    expect(q.activeFilterCount()).toBe(1);
  });

  it('goes back to page 1 when a filter or search changes', async () => {
    const q = await open('/transactions?page=4&type=income');

    q.setFilter('category_id', 12);
    expect(await settle()).toBe('/transactions?type=income&category_id=12');

    q.setSearch('  rent  ');
    expect(await settle()).toBe('/transactions?type=income&category_id=12&search=rent');

    q.setFilter('type', null);
    expect(await settle()).toBe('/transactions?category_id=12&search=rent');
  });

  it('keeps filters when paging and leaves defaults out of the URL', async () => {
    const q = await open('/transactions?type=expense');

    q.setPage({ pageIndex: 1, pageSize: 25, length: 100 });
    expect(await settle()).toBe('/transactions?type=expense&page=2');

    q.setPage({ pageIndex: 0, pageSize: 100, length: 100 });
    expect(await settle()).toBe('/transactions?type=expense&per_page=100');
  });

  it('writes the sort direction and clears it when sorting is turned off', async () => {
    const q = await open('/transactions');

    q.setSort({ active: 'amount', direction: 'desc' });
    expect(await settle()).toBe('/transactions?sort=-amount');

    q.setSort({ active: 'amount', direction: '' });
    expect(await settle()).toBe('/transactions');
    expect(q.sort()).toBe('-transaction_date');
  });

  it('reset clears search, sort and filters but keeps the page size', async () => {
    const q = await open('/transactions?search=x&sort=amount&type=income&category_id=3&per_page=50');
    q.reset();
    expect(await settle()).toBe('/transactions?per_page=50');
  });

  it('ignores nonsense page numbers', async () => {
    const q = await open('/transactions?page=-2');
    expect(q.page()).toBe(1);
  });
});

describe('latestValue', () => {
  it('keeps the last loaded value while the next request is in flight', () => {
    const loaded = signal<string[] | undefined>(['page 1']);
    const resource = { hasValue: () => loaded() !== undefined, value: () => loaded()! };

    const value = TestBed.runInInjectionContext(() => latestValue(resource));
    expect(value()).toEqual(['page 1']);

    loaded.set(undefined); // loading page 2
    expect(value()).toEqual(['page 1']);

    loaded.set(['page 2']);
    expect(value()).toEqual(['page 2']);
  });
});
