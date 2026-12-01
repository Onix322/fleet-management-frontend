import {DecimalPipe} from '@angular/common';
import {Component, computed, effect, inject, input, signal} from '@angular/core';
import {RouterLink} from '@angular/router';
import {
  AnimateOnChangeDirective,
  CapsuleComponent,
  ExpandableRowComponent,
  ImageComponent,
  MediaCarouselComponent,
  NavPillComponent,
  PageHeaderComponent,
  SectionHeaderComponent,
  SkeletonComponent,
  SkeletonRowComponent,
} from '../../plugin-sdk';
import {ImageProfile, InspectionPerimeter, Report, VanPageDto, VanSummary} from '../../models/fleet.models';
import {toReportExpandableRow} from '../../models/report-row.mapper';
import {FleetDataService} from './fleet-data.service';

@Component({
  selector: 'app-fleet-vehicle-page',
  imports: [
    DecimalPipe,
    RouterLink,
    CapsuleComponent,
    ImageComponent,
    MediaCarouselComponent,
    NavPillComponent,
    PageHeaderComponent,
    SectionHeaderComponent,
    SkeletonComponent,
    SkeletonRowComponent,
    AnimateOnChangeDirective,
  ],
  templateUrl: './fleet-vehicle-page.component.html',
  styleUrl: './fleet-vehicle-page.component.css',
})
export class FleetVehiclePageComponent {
  readonly vehicleId = input.required<string>();

  private readonly data = inject(FleetDataService);

  readonly loading = this.data.loadingVanPage;
  readonly dataVersion = this.data.version;
  readonly vehicle = this.data.loadedVehicle;
  readonly profileImages = this.data.loadedProfileImages;

  private readonly loadVehicle = effect(() => {
    const id = this.vehicleId();
    if (id) {
      this.data.ensureLoadedVanPage(id);
    }
  });

  private readonly loadImages = effect(() => {
    this.vehicle()
      ?.profileImages.forEach((image) => this.data.ensureLoadedProfileImages(image))
  })

  readonly photos = computed(() => {
    return this.profileImages().filter((src): src is string => Boolean(src));
  });

  readonly mainImageProfile = computed(() => this.data.mainImageProfile())


  readonly damagePhotos = computed(() => [""]);
  readonly skeletonTiles = [1, 2, 3, 4, 5];
  readonly skeletonFacts = [1, 2, 3, 4, 5, 6, 7, 8];
  readonly skeletonRows = [1, 2];

  //toggle(report: Report): void {
  // this.expandedReportId.update((id) => (id === report.id ? null : report.id));
  //}

  parseDate(date: number): string {
    let parsedDate = new Date(date);
    return parsedDate.toLocaleDateString('en-US', {formatMatcher: "basic"})
  }
}
