import { Component, inject, input } from '@angular/core';
import { AuthPort } from '../auth/auth.port';
import { ButtonDirective } from '../kit/button.directive';
import { LoadingSkeletonComponent } from '../kit/loading-skeleton.component';
import { StatusScreenComponent } from '../kit/status-screen.component';
import { GregHistoryStore } from './greg-history.store';

/** Loading, unavailable, denied and signed-out states for the history pages (shown only when no data is on screen). */
@Component({
  selector: 'gcsp-greg-history-status', imports: [ButtonDirective, LoadingSkeletonComponent, StatusScreenComponent],
  template: `@switch (store.state()) {
    @case ('loading') { <div gcspLoadingSkeleton label="Loading the release history." [layout]="layout()"></div> }
    @case ('denied') { <gcsp-status-screen title="Access not available" message="Your account does not have access to this page." [level]="2" /> }
    @case ('auth-required') { <gcsp-status-screen title="Sign in again" message="Your session has ended." [level]="2"><button gcspButton type="button" (click)="signIn()">Sign in</button></gcsp-status-screen> }
    @default { <gcsp-status-screen title="Release history is not available" message="We could not load the release history just now." [level]="2"><button gcspButton type="button" (click)="store.reload()">Try again</button></gcsp-status-screen> }
  }`,
  styles: ':host { display: block; min-width: 0; }',
})
export class GregHistoryStatusComponent {
  readonly layout = input<'dashboard' | 'plan'>('dashboard');
  readonly store = inject(GregHistoryStore);
  private readonly auth = inject(AuthPort);
  signIn(): Promise<void> { return this.auth.signIn('/gcsp/greg/overview'); }
}
