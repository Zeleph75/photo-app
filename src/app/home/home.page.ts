import { Component, OnInit } from '@angular/core';
import { NgFor, NgIf, DatePipe, DecimalPipe } from '@angular/common';
import { PhotoService, UserPhoto } from '../services/photo.service';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';

import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonGrid,
  IonRow,
  IonCol,
  IonImg,
  IonFab,
  IonFabButton,
  IonIcon,
  IonButton,
} from '@ionic/angular/standalone';
import { AlertController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { heart, heartOutline } from 'ionicons/icons';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    NgFor,
    NgIf,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonGrid,
    IonRow,
    IonCol,
    IonImg,
    IonFab,
    IonFabButton,
    IonIcon,
    IonButton,
    DatePipe,
    DecimalPipe,
  ],
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
})
export class HomePage implements OnInit {
  constructor(public photoService: PhotoService, private alertCtrl: AlertController) {
    addIcons({ heart, heartOutline });
  }

  // Stocke les métadonnées visibles par fichier
  public infoByFile: { [filepath: string]: {
    filename: string;
    sizeBytes?: number;
    modified?: number;
    uri?: string;
    mimeType?: string;
    location?: {
      latitude: number;
      longitude: number;
      accuracy?: number;
      timestamp?: number;
    };
  } } = {};

  async ngOnInit() {
    await this.photoService.loadSaved();
  }

  addPhotoToGallery() {
    this.photoService.addNewToGallery();
  }

  toggleLike(photo: UserPhoto, event: Event) {
    event.stopPropagation(); // Empêche le clic sur la photo de se déclencher
    this.photoService.toggleLike(photo);
  }


  async showPhotoInfo(photo: UserPhoto) {
    const info = await this.fetchPhotoInfo(photo);
    const lines: string[] = [
      `Nom: ${info.filename}`,
      info.sizeBytes != null ? `Taille: ${info.sizeBytes} o` : undefined,
      info.modified != null ? `Modifié: ${new Date(info.modified).toLocaleString()}` : undefined,
      info.uri ? `URI: ${info.uri}` : undefined,
      info.location ? `Localisation: ${info.location.latitude.toFixed(6)}, ${info.location.longitude.toFixed(6)}` : undefined,
      info.location?.accuracy ? `Précision: ±${Math.round(info.location.accuracy)}m` : undefined,
    ].filter(Boolean) as string[];

    const alert = await this.alertCtrl.create({
      header: 'Infos Photo',
      message: lines.join('<br/>'),
      buttons: ['OK'],
    });
    await alert.present();
  }

  async togglePhotoInfo(photo: UserPhoto) {
    if (this.infoByFile[photo.filepath]) {
      delete this.infoByFile[photo.filepath];
      this.infoByFile = { ...this.infoByFile }; // trigger change detection
      return;
    }
    const info = await this.fetchPhotoInfo(photo);
    this.infoByFile = { ...this.infoByFile, [photo.filepath]: info };
  }

  private async fetchPhotoInfo(photo: UserPhoto) {
    if (Capacitor.getPlatform() === 'web') {
      return { 
        filename: photo.filepath,
        location: photo.location
      };
    }
    let sizeBytes: number | undefined;
    let modified: number | undefined;
    let uri: string | undefined;
    let mimeType: string | undefined;

    try {
      const stat = await Filesystem.stat({ directory: Directory.Data, path: photo.filepath });
      sizeBytes = stat.size ?? sizeBytes;
      modified = stat.mtime ?? modified;
    } catch {}

    try {
      const fileUri = await Filesystem.getUri({ directory: Directory.Data, path: photo.filepath });
      uri = fileUri.uri;
    } catch {}

    if (sizeBytes == null || sizeBytes === 0) {
      try {
        const read = await Filesystem.readFile({ directory: Directory.Data, path: photo.filepath });
        const dataUrl = read.data as string;
        const commaIdx = dataUrl.indexOf(',');
        if (commaIdx > -1) {
          const header = dataUrl.slice(0, commaIdx);
          const base64 = dataUrl.slice(commaIdx + 1);
          mimeType = header.match(/data:([^;]+)/)?.[1];
          const padding = (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
          sizeBytes = Math.floor(base64.length * 3 / 4) - padding;
        }
      } catch {}
    }

    return { 
      filename: photo.filepath, 
      sizeBytes, 
      modified, 
      uri, 
      mimeType,
      location: photo.location
    };
  }
}
