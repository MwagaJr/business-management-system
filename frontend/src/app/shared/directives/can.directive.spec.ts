import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '@core/auth/auth.service';
import { CanDirective } from './can.directive';

@Component({
  imports: [CanDirective],
  template: `
    <button *appCan="'customers.create'" id="create">New customer</button>
    <button *appCan="['users.view', 'roles.manage']" id="both">Admin</button>
    <button *appCan="['users.view', 'roles.manage']; any: true" id="either">Admin menu</button>
  `,
})
class Host {}

describe('*appCan', () => {
  const granted = signal<string[]>([]);
  const can = (...p: string[]) => p.every((x) => granted().includes(x));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: { can, canAny: (...p: string[]) => p.some((x) => can(x)) } }],
    });
  });

  function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    return { fixture, shown: (id: string) => !!el.querySelector(`#${id}`) };
  }

  it('hides controls the user may not use', () => {
    granted.set([]);
    const { shown } = render();
    expect(shown('create')).toBe(false);
    expect(shown('both')).toBe(false);
    expect(shown('either')).toBe(false);
  });

  it('needs every permission by default, or one with any: true', () => {
    granted.set(['users.view']);
    const { shown } = render();
    expect(shown('both')).toBe(false);
    expect(shown('either')).toBe(true);
  });

  it('reacts when permissions change (e.g. after a role update)', async () => {
    granted.set([]);
    const { fixture, shown } = render();
    expect(shown('create')).toBe(false);

    granted.set(['customers.create']);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(shown('create')).toBe(true);

    granted.set([]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(shown('create')).toBe(false);
  });
});
