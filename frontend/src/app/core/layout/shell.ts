import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from '@core/auth/auth.service';
import { AppSettingsService } from '@core/services/app-settings.service';
import { ThemeService } from '@core/services/theme.service';
import { InitialsPipe } from '@shared/pipes/format.pipes';
import { NAVIGATION } from './navigation';

// icons: left_panel_open left_panel_close light_mode dark_mode
const COLLAPSED_KEY = 'mb-sidebar-collapsed';

/** Authenticated app frame: dark sidebar (collapsible; a drawer on mobile) and a top bar. */
@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatSidenavModule,
    MatIconModule,
    MatButtonModule,
    MatMenuModule,
    MatDividerModule,
    MatTooltipModule,
    InitialsPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-sidenav-container class="container">
      <mat-sidenav
        class="sidebar"
        [class.collapsed]="collapsed()"
        [mode]="isMobile() ? 'over' : 'side'"
        [opened]="!isMobile() || mobileOpen()"
        (closedStart)="mobileOpen.set(false)"
      >
        <div class="brand">
          <div class="logo" aria-hidden="true">
            <svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M16 3c-5 4.5-5 21.5 0 26M16 3c5 4.5 5 21.5 0 26M3.5 16h25" fill="none" stroke="currentColor" stroke-width="2"/></svg>
          </div>
          @if (!collapsed()) {
            <div class="brand-text">
              <strong>Meridian</strong>
              <span>{{ company() }}</span>
            </div>
          }
        </div>

        <nav class="nav" aria-label="Main">
          @for (group of navigation(); track group.label) {
            @if (!collapsed()) {
              <div class="group-label">{{ group.label }}</div>
            } @else {
              <div class="group-rule"></div>
            }
            @for (item of group.items; track item.link) {
              <a
                class="nav-item"
                [routerLink]="item.link"
                routerLinkActive="active"
                [routerLinkActiveOptions]="{ exact: !!item.exact }"
                [matTooltip]="collapsed() ? item.label : ''"
                matTooltipPosition="right"
                (click)="mobileOpen.set(false)"
              >
                <mat-icon [svgIcon]="item.icon" />
                @if (!collapsed()) {
                  <span>{{ item.label }}</span>
                }
              </a>
            }
          }
        </nav>

        @if (!isMobile()) {
          <button class="collapse" type="button" (click)="toggleCollapsed()" [attr.aria-label]="collapsed() ? 'Expand sidebar' : 'Collapse sidebar'">
            <mat-icon [svgIcon]="collapsed() ? 'left_panel_open' : 'left_panel_close'" />
            @if (!collapsed()) {
              <span>Collapse</span>
            }
          </button>
        }
      </mat-sidenav>

      <mat-sidenav-content class="content">
        <header class="topbar">
          @if (isMobile()) {
            <button mat-icon-button aria-label="Open menu" (click)="mobileOpen.set(true)"><mat-icon svgIcon="menu" /></button>
          }
          <div class="spacer"></div>

          <button mat-icon-button (click)="theme.toggle()" [matTooltip]="theme.mode() === 'dark' ? 'Light mode' : 'Dark mode'">
            <mat-icon [svgIcon]="theme.mode() === 'dark' ? 'light_mode' : 'dark_mode'" />
          </button>

          <button class="user" type="button" [matMenuTriggerFor]="userMenu">
            <span class="avatar">{{ user()?.name | initials }}</span>
            <span class="who">
              <strong>{{ user()?.name }}</strong>
              <small>{{ user()?.roles?.join(', ') }}</small>
            </span>
            <mat-icon svgIcon="keyboard_arrow_down" />
          </button>
          <mat-menu #userMenu="matMenu" xPosition="before">
            <div class="menu-head">
              <strong>{{ user()?.name }}</strong>
              <span>{{ user()?.email }}</span>
            </div>
            <mat-divider />
            <a mat-menu-item routerLink="/profile"><mat-icon svgIcon="person" />My profile</a>
            <button mat-menu-item (click)="theme.toggle()"><mat-icon svgIcon="contrast" />Toggle theme</button>
            <mat-divider />
            <button mat-menu-item (click)="auth.logout()"><mat-icon svgIcon="logout" />Sign out</button>
          </mat-menu>
        </header>

        <main id="main">
          <router-outlet />
        </main>
      </mat-sidenav-content>
    </mat-sidenav-container>
  `,
  styles: `
    :host { display: block; height: 100%; }
    .container { height: 100%; background: var(--mb-bg); }

    .sidebar {
      width: var(--mb-sidebar-width); background: var(--mb-ink); color: var(--mb-ink-text); border-right: 0;
      border-radius: 0; display: flex; flex-direction: column; transition: width 160ms ease;
    }
    .sidebar.collapsed { width: var(--mb-sidebar-collapsed); }
    :host ::ng-deep .sidebar .mat-drawer-inner-container { display: flex; flex-direction: column; overflow: hidden; }

    .brand { display: flex; align-items: center; gap: 10px; height: 64px; padding: 0 18px; flex: none; }
    .logo { display: grid; place-items: center; width: 34px; height: 34px; flex: none; border-radius: 9px;
      background: linear-gradient(135deg, #3d63f0, #1f3aa6); color: #fff; }
    .logo svg { width: 22px; height: 22px; }
    .brand-text { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
    .brand-text strong { color: var(--mb-ink-text-strong); font-size: 15px; letter-spacing: -0.01em; }
    .brand-text span { font-size: 11.5px; color: #7d869b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .nav { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 12px 12px; scrollbar-width: thin; scrollbar-color: var(--mb-ink-3) transparent; }
    .group-label { padding: 16px 10px 6px; font-size: 10.5px; font-weight: 650; text-transform: uppercase; letter-spacing: 0.08em; color: #6b7489; }
    .group-rule { height: 1px; margin: 10px 8px; background: var(--mb-ink-3); }
    .nav-item {
      display: flex; align-items: center; gap: 12px; height: 38px; padding: 0 10px; margin: 1px 0; border-radius: 8px;
      color: var(--mb-ink-text); font-size: 13.5px; font-weight: 500; text-decoration: none; white-space: nowrap;
    }
    .nav-item mat-icon { width: 20px; height: 20px; color: #8a93a8; }
    .nav-item:hover { background: var(--mb-ink-2); color: #fff; }
    .nav-item.active { background: var(--mb-ink-3); color: #fff; box-shadow: inset 3px 0 0 var(--mb-ink-accent); }
    .nav-item.active mat-icon { color: var(--mb-ink-accent); }
    .collapsed .nav-item { justify-content: center; padding: 0; }
    .collapsed .nav { padding: 4px 10px 12px; }

    .collapse { display: flex; align-items: center; gap: 10px; margin: 8px 12px 14px; height: 36px; padding: 0 10px; border: 0;
      border-radius: 8px; background: transparent; color: #7d869b; font: inherit; font-size: 13px; cursor: pointer; flex: none; }
    .collapse:hover { background: var(--mb-ink-2); color: #fff; }
    .collapsed .collapse { justify-content: center; padding: 0; }
    .collapse mat-icon { width: 20px; height: 20px; }

    .content { display: flex; flex-direction: column; }
    .topbar {
      position: sticky; top: 0; z-index: 5; flex: none; display: flex; align-items: center; gap: 6px; height: var(--mb-topbar-height);
      padding: 0 20px; background: color-mix(in srgb, var(--mb-bg) 85%, transparent); backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--mb-border);
    }
    .user { display: flex; align-items: center; gap: 10px; padding: 4px 8px 4px 4px; border: 0; border-radius: 10px;
      background: transparent; color: inherit; font: inherit; cursor: pointer; text-align: left; }
    .user:hover { background: var(--mb-hover); }
    .avatar { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; flex: none;
      background: var(--mb-brand-soft); color: var(--mb-brand); font-weight: 650; font-size: 13px; }
    .who { display: flex; flex-direction: column; line-height: 1.2; }
    .who strong { font-size: 13px; font-weight: 600; }
    .who small { font-size: 11.5px; color: var(--mb-text-3); }
    .user mat-icon { width: 18px; height: 18px; color: var(--mb-text-3); }
    @media (max-width: 640px) { .who { display: none; } }

    .menu-head { display: flex; flex-direction: column; padding: 10px 16px 12px; min-width: 220px; }
    .menu-head span { font-size: 12.5px; color: var(--mb-text-3); }
    main { flex: 1; }
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  private readonly settings = inject(AppSettingsService);
  private readonly router = inject(Router);

  protected readonly user = this.auth.user;
  protected readonly company = this.settings.companyName;
  protected readonly isMobile = toSignal(
    inject(BreakpointObserver).observe('(max-width: 960px)').pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  protected readonly mobileOpen = signal(false);
  protected readonly collapsed = signal(localStorage.getItem(COLLAPSED_KEY) === '1');

  protected readonly navigation = computed(() => {
    this.user(); // re-filter when the user (and so the permissions) change
    return NAVIGATION.map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permission || this.auth.can(item.permission)),
    })).filter((group) => group.items.length > 0);
  });

  constructor() {
    // Return focus/scroll to the top of the page after navigation.
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      document.querySelector('.mat-sidenav-content')?.scrollTo({ top: 0 });
    });
  }

  protected toggleCollapsed(): void {
    this.collapsed.update((value) => !value);
    localStorage.setItem(COLLAPSED_KEY, this.collapsed() ? '1' : '0');
  }
}
