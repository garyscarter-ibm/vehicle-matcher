import { Component, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthPort } from '../auth/auth.port';
import { safeReturnTo } from '../auth/route-policy';
import { ButtonDirective } from '../kit/button.directive';
import { StatusScreenComponent } from '../kit/status-screen.component';
import { LoadingSkeletonComponent } from '../kit/loading-skeleton.component';
@Component({ selector: 'gcsp-state-page', imports: [StatusScreenComponent, ButtonDirective, LoadingSkeletonComponent], template: `
  @if (kind === 'not-found') { <gcsp-status-screen title="Page not found" message="Check the link or return to your home."><button gcspButton type="button" (click)="home()">Go to your home</button></gcsp-status-screen> }
  @else if (kind === 'sign-in' && (auth.state().status === 'loading' || !autoTried() || working())) { <span class="gcsp-vh" role="status">Taking you to sign in</span> }
  @else if (auth.state().status === 'loading' || callbackBusy()) { <div gcspLoadingSkeleton label="Loading your account" layout="feature"></div> }
  @else if (kind === 'denied' || auth.state().status === 'denied') { <gcsp-status-screen title="Access not available" message="Your account does not have access to this page."><button gcspButton type="button" (click)="home()">Go to your home</button></gcsp-status-screen> }
  @else if (kind === 'sign-in' && auth.state().status !== 'unavailable') {
    <gcsp-status-screen title="Sign in" message="Sign in to your Group Car Schemes account."><button gcspButton type="button" (click)="signIn()">Sign in</button></gcsp-status-screen>
  }
  @else if (auth.state().status === 'unavailable' || kind === 'unavailable' || kind === 'callback' || callbackFailed()) { <gcsp-status-screen title="Account unavailable" message="We could not load your account. Please try again."><button gcspButton type="button" [disabled]="working()" (click)="retry()">Try again</button></gcsp-status-screen> }
  @else { <gcsp-status-screen [title]="title" message="This page is not available yet." /> }
  @if (actionFailed()) { <p role="alert" class="gcsp-field-error">We could not complete that request. Please try again.</p> }
` })
export class StatePageComponent implements OnInit {
  readonly auth = inject(AuthPort); private readonly route = inject(ActivatedRoute); private readonly router = inject(Router);
  readonly kind: string = this.route.snapshot.data['kind'] ?? 'feature'; readonly title: string = this.route.snapshot.data['title'] ?? 'Group Car Schemes';
  readonly working = signal(false); readonly callbackBusy = signal(false); readonly callbackFailed = signal(false); readonly actionFailed = signal(false);
  readonly autoTried = signal(false);
  // Starts sign-in once per page; a failed start or a Back return shows the manual button, so it cannot loop.
  private readonly autoSignIn = effect(() => { if (this.kind === 'sign-in' && this.auth.state().status === 'signed-out' && !this.autoTried()) untracked(() => { this.autoTried.set(true); void this.signIn(); }); });
  async ngOnInit(): Promise<void> {
    if (this.kind !== 'callback') return;
    this.callbackBusy.set(true);
    try { const target = await this.auth.completeSignIn(); if (this.auth.state().status === 'ready') await this.router.navigateByUrl(safeReturnTo(typeof target === 'string' ? target : null).replace(/^\/gcsp/, '')); else this.callbackFailed.set(true); }
    catch { this.callbackFailed.set(true); } finally { this.callbackBusy.set(false); }
  }
  async signIn(): Promise<void> { await this.run(() => this.auth.signIn(safeReturnTo(this.route.snapshot.queryParamMap.get('returnTo')))); }
  async retry(): Promise<void> { await this.run(async () => {
    const target = await this.auth.retry();
    const returnTo = safeReturnTo(typeof target === 'string' ? target : this.route.snapshot.queryParamMap.get('returnTo') ?? `/gcsp${this.router.url}`);
    if (this.auth.state().status === 'ready') await this.router.navigateByUrl(returnTo.replace(/^\/gcsp/, '') || '/', { onSameUrlNavigation: 'reload' });
    else if (this.auth.state().status === 'signed-out') await this.router.navigate(['/sign-in'], { queryParams: { returnTo } });
  }); }
  async home(): Promise<void> { await this.router.navigate(['/'], { queryParamsHandling: 'preserve', preserveFragment: true }); }
  private async run(action: () => Promise<unknown>): Promise<void> { if (this.working()) return; this.working.set(true); this.actionFailed.set(false); try { await action(); } catch { this.actionFailed.set(true); } finally { this.working.set(false); } }
}
