import { ChangeDetectionStrategy, Component, Injectable, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Observable, map } from 'rxjs';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  /** Destructive actions get a red confirm button and a warning icon. */
  destructive?: boolean;
}

// icons: warning help
@Component({
  selector: 'app-confirm-dialog',
  imports: [MatDialogModule, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="confirm">
      <div class="icon" [class.danger]="data.destructive">
        <mat-icon [svgIcon]="data.destructive ? 'warning' : 'help'" />
      </div>
      <div>
        <h2>{{ data.title }}</h2>
        <p>{{ data.message }}</p>
      </div>
    </div>
    <mat-dialog-actions align="end">
      <button mat-button [mat-dialog-close]="false">{{ data.cancelText ?? 'Cancel' }}</button>
      <button
        mat-flat-button
        [class.danger-button]="data.destructive"
        [mat-dialog-close]="true"
        cdkFocusInitial
      >
        {{ data.confirmText ?? 'Confirm' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .confirm { display: flex; gap: 16px; padding: 24px 24px 8px; }
    .icon {
      display: grid; place-items: center; flex: 0 0 40px; height: 40px; border-radius: 50%;
      background: var(--mb-brand-soft); color: var(--mb-brand);
    }
    .icon.danger { background: var(--mb-expense-soft); color: var(--mb-expense); }
    h2 { font-size: 16px; margin: 2px 0 6px; }
    p { margin: 0; color: var(--mb-text-2); line-height: 1.55; }
    .danger-button { --mat-button-filled-container-color: var(--mb-expense); --mat-button-filled-label-text-color: #fff; }
  `,
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmOptions>(MAT_DIALOG_DATA);
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly dialog = inject(MatDialog);

  /** Emits true when the user confirms. */
  ask(options: ConfirmOptions): Observable<boolean> {
    return this.dialog
      .open(ConfirmDialog, { data: options, width: '440px', autoFocus: 'dialog' })
      .afterClosed()
      .pipe(map((result) => result === true));
  }
}
