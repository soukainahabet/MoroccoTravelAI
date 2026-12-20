import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import type * as Leaflet from 'leaflet';

import { MapPoint, MOROCCO_BOUNDS } from '../map-data';

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">contributeurs OpenStreetMap</a>';
const FOCUS_ZOOM = 11;
/** Leaflet's stylesheet, built as a separate bundle (`angular.json`, not injected) and added with the first map. */
const LEAFLET_CSS = 'leaflet.css';

function loadLeafletStyles(): void {
  if (!document.querySelector(`link[href="${LEAFLET_CSS}"]`)) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = LEAFLET_CSS;
    document.head.appendChild(link);
  }
}

/**
 * Interactive map (Leaflet + OpenStreetMap tiles, no API key): one keyboard-focusable marker per point, zoom and pan,
 * return to the general view of Morocco. Leaflet is loaded on demand, with the map page only.
 */
@Component({
  selector: 'mt-map-view',
  templateUrl: './map-view.html',
  styleUrl: './map-view.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapView {
  readonly points = input.required<readonly MapPoint[]>();
  readonly selectedId = input<number | null>(null);
  readonly label = input('Carte interactive du Maroc');
  /** Draws a line through the points, in their order (route of a day). */
  readonly route = input(false);
  /** Frames the points after each change, instead of keeping the view of Morocco. */
  readonly fitToPoints = input(false);
  readonly pointSelected = output<number>();

  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');

  private readonly container = viewChild.required<ElementRef<HTMLElement>>('map');
  private leaflet: typeof Leaflet | null = null;
  private map: Leaflet.Map | null = null;
  private layer: Leaflet.LayerGroup | null = null;
  private routeLine: Leaflet.Polyline | null = null;
  private markers = new Map<number, Leaflet.Marker>();

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      loadLeafletStyles();
      import('leaflet')
        .then((module) => {
          if (destroyRef.destroyed) return;
          this.leaflet = (module as { default?: typeof Leaflet }).default ?? module;
          this.create();
          this.status.set('ready');
        })
        .catch(() => this.status.set('error'));
    });
    destroyRef.onDestroy(() => this.map?.remove());

    // Markers follow the points (filters, search).
    effect(() => {
      const points = this.points();
      if (this.status() === 'ready') this.draw(points);
    });
    // The selected marker is highlighted and brought into view.
    effect(() => {
      const id = this.selectedId();
      if (this.status() !== 'ready') return;
      for (const [markerId, marker] of this.markers) {
        marker.getElement()?.classList.toggle('mt-marker--selected', markerId === id);
        marker.setZIndexOffset(markerId === id ? 1000 : 0);
      }
      const selected = id === null ? undefined : this.markers.get(id);
      if (selected && this.map && !this.map.getBounds().pad(-0.1).contains(selected.getLatLng())) {
        this.map.panTo(selected.getLatLng());
      }
    });
  }

  /** Back to the whole of Morocco, or to the points when the map frames them. */
  resetView(): void {
    if (this.fitToPoints() && this.markers.size > 0 && this.map && this.leaflet) {
      const bounds = this.leaflet.latLngBounds([...this.markers.values()].map((m) => m.getLatLng()));
      this.map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
      return;
    }
    this.map?.fitBounds([[...MOROCCO_BOUNDS[0]], [...MOROCCO_BOUNDS[1]]], { padding: [16, 16] });
  }

  /** Zooms on a point (from the list beside the map). */
  focus(id: number): void {
    const marker = this.markers.get(id);
    if (marker && this.map) {
      this.map.setView(marker.getLatLng(), Math.max(this.map.getZoom(), FOCUS_ZOOM));
    }
  }

  private create(): void {
    const L = this.leaflet!;
    this.map = L.map(this.container().nativeElement, { zoomControl: true, minZoom: 4, maxZoom: 18, worldCopyJump: false });
    this.map.attributionControl.setPrefix(false);
    L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(this.map);
    this.layer = L.layerGroup().addTo(this.map);
    this.resetView();
  }

  private draw(points: readonly MapPoint[]): void {
    const L = this.leaflet!;
    this.layer!.clearLayers();
    this.markers.clear();
    this.routeLine = null;
    for (const point of points) {
      const marker = L.marker([point.latitude, point.longitude], {
        title: point.name,
        alt: point.name,
        keyboard: true,
        riseOnHover: true,
        icon: L.divIcon({
          className: `mt-marker mt-marker--${point.category.toLowerCase()}${point.badge ? ' mt-marker--badge' : ''}`,
          html: `<span aria-hidden="true">${point.badge ? `<b>${escapeHtml(point.badge)}</b>` : ''}</span>`,
          iconSize: [30, 30],
          iconAnchor: [15, 30],
        }),
      });
      marker.on('click', () => this.pointSelected.emit(point.id));
      // Keyboard: Leaflet only reports a "keypress" on the focused marker.
      marker.on('keypress', (event: Leaflet.LeafletKeyboardEvent) => {
        if (event.originalEvent.key === 'Enter' || event.originalEvent.key === ' ') {
          event.originalEvent.preventDefault();
          this.pointSelected.emit(point.id);
        }
      });
      marker.addTo(this.layer!);
      marker.getElement()?.setAttribute('aria-label', `${point.name} : afficher la fiche`);
      marker.getElement()?.classList.toggle('mt-marker--selected', point.id === this.selectedId());
      this.markers.set(point.id, marker);
    }
    if (this.route() && points.length > 1) {
      this.routeLine = L.polyline(
        points.map((p) => [p.latitude, p.longitude] as [number, number]),
        { color: '#a3472a', weight: 3, opacity: 0.8, dashArray: '6 8', interactive: false },
      ).addTo(this.layer!);
    }
    if (this.fitToPoints()) {
      this.resetView();
    }
  }
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
