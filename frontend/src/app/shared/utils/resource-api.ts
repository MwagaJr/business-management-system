import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/http/api';

/** Typed CRUD calls for one REST resource, e.g. resourceApi<Employee>('employees'). */
export interface ResourceApi<T> {
  readonly url: string;
  itemUrl(id: number | string): string;
  get(id: number | string): Observable<T>;
  create(body: object): Observable<T>;
  update(id: number | string, body: object): Observable<T>;
  remove(id: number | string): Observable<void>;
}

/** Call in an injection context (component field initialiser). */
export function resourceApi<T>(path: string): ResourceApi<T> {
  const http = inject(HttpClient);
  const url = `${API}/${path}`;
  const itemUrl = (id: number | string) => `${url}/${id}`;

  return {
    url,
    itemUrl,
    get: (id) => http.get<T>(itemUrl(id)),
    create: (body) => http.post<T>(url, body),
    update: (id, body) => http.put<T>(itemUrl(id), body),
    remove: (id) => http.delete<void>(itemUrl(id)),
  };
}
