import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { Router, RouterLink } from '@angular/router';
import { API } from '@core/http/api';
import { Department, Employee, Paginated } from '@core/models/api';
import { OptionsService } from '@core/services/options.service';
import { PageHeader } from '@shared/components/page-header';
import { SearchInput } from '@shared/components/search-input';
import { EmptyState, ErrorState, TableSkeleton } from '@shared/components/states';
import { StatusChip } from '@shared/components/status-chip';
import { CanDirective } from '@shared/directives/can.directive';
import { AppDatePipe, InitialsPipe, LabelPipe, MoneyPipe } from '@shared/pipes/format.pipes';
import { injectListQuery, latestValue } from '@shared/utils/list-query';

// icons: filter_alt_off
@Component({
  selector: 'app-employee-list',
  imports: [
    RouterLink,
    MatTableModule,
    MatSortModule,
    MatPaginatorModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    PageHeader,
    SearchInput,
    EmptyState,
    ErrorState,
    TableSkeleton,
    StatusChip,
    CanDirective,
    AppDatePipe,
    MoneyPipe,
    LabelPipe,
    InitialsPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Employees" [subtitle]="headcount()">
        <a mat-stroked-button routerLink="/departments"><mat-icon svgIcon="account_tree" /> Departments</a>
        <a mat-flat-button *appCan="'employees.create'" routerLink="/employees/new"><mat-icon svgIcon="person_add" /> Add employee</a>
      </app-page-header>

      <div class="card table-card">
        <div class="list-toolbar">
          <app-search-input placeholder="Search name, email, number or title…" [value]="q.search()" (search)="q.setSearch($event)" />
          <mat-select class="filter-select" placeholder="All departments" [value]="q.filters().department_id"
            (selectionChange)="q.setFilter('department_id', $event.value)">
            <mat-option value="">All departments</mat-option>
            @for (d of departments(); track d.id) {
              <mat-option [value]="'' + d.id">{{ d.name }}</mat-option>
            }
          </mat-select>
          <mat-select class="filter-select" placeholder="Any status" [value]="q.filters().status" (selectionChange)="q.setFilter('status', $event.value)">
            <mat-option value="">Any status</mat-option>
            @for (o of options()?.employment_statuses; track o.value) {
              <mat-option [value]="o.value">{{ o.label }}</mat-option>
            }
          </mat-select>
          <mat-select class="filter-select" placeholder="Any type" [value]="q.filters().employment_type"
            (selectionChange)="q.setFilter('employment_type', $event.value)">
            <mat-option value="">Any type</mat-option>
            @for (o of options()?.employment_types; track o.value) {
              <mat-option [value]="o.value">{{ o.label }}</mat-option>
            }
          </mat-select>
          @if (q.activeFilterCount() || q.search()) {
            <button mat-button (click)="q.reset()"><mat-icon svgIcon="filter_alt_off" /> Clear</button>
          }
        </div>

        @if (list.error()) {
          <app-error-state [error]="list.error()" (retry)="list.reload()" />
        } @else if (!page()) {
          <app-table-skeleton />
        } @else if (page()!.data.length === 0) {
          <app-empty-state icon="badge" title="No employees found"
            [message]="q.search() || q.activeFilterCount() ? 'Try a different search or clear the filters.' : 'Add your first employee to get started.'" />
        } @else {
          <div class="table-scroll" [class.reloading]="list.isLoading()">
            <table mat-table [dataSource]="page()!.data" matSort [matSortActive]="q.sortActive()" [matSortDirection]="q.sortDirection()"
              (matSortChange)="q.setSort($event)" matSortDisableClear>
              <ng-container matColumnDef="last_name">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>Employee</th>
                <td mat-cell *matCellDef="let e">
                  <div class="person">
                    <span class="avatar">{{ e.full_name | initials }}</span>
                    <div class="stack-tight">
                      <a class="cell-primary row-link" [routerLink]="['/employees', e.id]">{{ e.full_name }}</a>
                      <span class="cell-secondary">{{ e.email }}</span>
                    </div>
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="employee_number">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>Number</th>
                <td mat-cell *matCellDef="let e" class="mono">{{ e.employee_number }}</td>
              </ng-container>
              <ng-container matColumnDef="role">
                <th mat-header-cell *matHeaderCellDef>Role</th>
                <td mat-cell *matCellDef="let e">
                  <div class="stack-tight">
                    <span>{{ e.job_title }}</span>
                    <span class="cell-secondary">{{ e.department?.name }}</span>
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="employment_type">
                <th mat-header-cell *matHeaderCellDef>Type</th>
                <td mat-cell *matCellDef="let e">{{ e.employment_type | label: 'employment_types' }}</td>
              </ng-container>
              <ng-container matColumnDef="status">
                <th mat-header-cell *matHeaderCellDef>Status</th>
                <td mat-cell *matCellDef="let e"><app-status-chip [value]="e.status" [label]="e.status | label: 'employment_statuses'" /></td>
              </ng-container>
              <ng-container matColumnDef="hire_date">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>Hired</th>
                <td mat-cell *matCellDef="let e" class="tabular">{{ e.hire_date | appDate }}</td>
              </ng-container>
              <ng-container matColumnDef="salary">
                <th mat-header-cell *matHeaderCellDef mat-sort-header class="num">Salary</th>
                <td mat-cell *matCellDef="let e" class="num">{{ e.salary | money }}</td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="columns"></tr>
              <tr mat-row *matRowDef="let e; columns: columns" class="clickable" (click)="open(e)"></tr>
            </table>
          </div>
          <mat-paginator [length]="page()!.meta.total" [pageIndex]="q.page() - 1" [pageSize]="q.perPage()"
            [pageSizeOptions]="[10, 25, 50, 100]" (page)="q.setPage($event)" showFirstLastButtons />
        }
      </div>
    </div>
  `,
})
export class EmployeeList {
  private readonly router = inject(Router);
  protected readonly options = inject(OptionsService).options;
  protected readonly q = injectListQuery({ sort: 'last_name', filters: ['department_id', 'status', 'employment_type'] as const });
  protected readonly columns = ['last_name', 'employee_number', 'role', 'employment_type', 'status', 'hire_date', 'salary'];

  protected readonly list = httpResource<Paginated<Employee>>(() => ({
    url: `${API}/employees`,
    params: this.q.params(),
  }));
  private readonly departmentList = httpResource<Paginated<Department>>(() => ({
    url: `${API}/departments`,
    params: { per_page: 100 },
  }));

  protected readonly page = latestValue(this.list);
  protected readonly total = computed(() => this.page()?.meta.total ?? 0);
  protected readonly departments = computed(() => (this.departmentList.hasValue() ? this.departmentList.value().data : []));
  protected readonly headcount = computed(() => {
    const people = this.total() === 1 ? 'person' : 'people';
    const depts = this.departments().length === 1 ? 'department' : 'departments';
    return `${this.total()} ${people} across ${this.departments().length} ${depts}`;
  });

  protected open(employee: Employee): void {
    void this.router.navigate(['/employees', employee.id]);
  }
}
