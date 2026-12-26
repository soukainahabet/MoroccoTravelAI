import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** `/admin/forbidden`: a signed-in user without the ADMIN role (403). */
@Component({
  selector: 'mt-admin-forbidden',
  imports: [RouterLink],
  template: `
    <div class="container-page max-w-2xl py-16">
      <div class="rounded-card bg-white p-10 text-center shadow-card">
        <p class="text-xs font-semibold tracking-[0.2em] text-terracotta-700 uppercase">Erreur 403</p>
        <h1 class="mt-3 text-3xl font-semibold">Accès réservé aux administrateurs</h1>
        <p class="mt-3 text-ink-muted">Votre compte n’a pas le rôle administrateur. Si vous pensez que c’est une erreur, contactez un administrateur de MoroccoTravelAI.</p>
        <div class="mt-6 flex flex-wrap justify-center gap-3">
          <a routerLink="/" class="btn btn-primary">Retour à l’accueil</a>
          <a routerLink="/account" class="btn btn-ghost border border-sand-300">Mon compte</a>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class AdminForbidden {}
