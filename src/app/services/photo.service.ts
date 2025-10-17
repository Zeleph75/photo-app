import { Injectable } from '@angular/core';
import { Camera, CameraResultType, CameraSource, Photo } from '@capacitor/camera';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Geolocation } from '@capacitor/geolocation';

export interface UserPhoto {
  filepath: string;
  webviewPath?: string;
  liked?: boolean;
  location?: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    timestamp?: number;
  };
}

@Injectable({
  providedIn: 'root'
})
export class PhotoService {
  public photos: UserPhoto[] = [];
  private PHOTO_STORAGE = 'photos';

  public async addNewToGallery() {
    // Demande les permissions nécessaires
    try {
      await Camera.requestPermissions();
    } catch {}
    try {
      await Geolocation.requestPermissions();
    } catch {}

    // Prend la photo
    const capturedPhoto = await Camera.getPhoto({
      resultType: CameraResultType.Uri,
      source: CameraSource.Camera,
      quality: 100
    });

    // Récupère la localisation
    let location;
    try {
      const coordinates = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 300000
      });
      location = {
        latitude: coordinates.coords.latitude,
        longitude: coordinates.coords.longitude,
        accuracy: coordinates.coords.accuracy,
        timestamp: coordinates.timestamp
      };
    } catch (error) {
      console.warn('Impossible de récupérer la localisation:', error);
    }

    const savedImageFile = await this.savePicture(capturedPhoto, location);
    this.photos.unshift(savedImageFile);

    Preferences.set({
      key: this.PHOTO_STORAGE,
      value: JSON.stringify(this.photos)
    });
  }

  public async loadSaved() {
    const photoList = await Preferences.get({ key: this.PHOTO_STORAGE });
    this.photos = photoList.value ? JSON.parse(photoList.value) : [];
  }

  private async savePicture(photo: Photo, location?: UserPhoto['location']): Promise<UserPhoto> {
    const response = await fetch(photo.webPath!);
    const blob = await response.blob();
    const base64Data = await this.convertBlobToBase64(blob) as string;
  
    const fileName = `${new Date().getTime()}.jpeg`;
    await Filesystem.writeFile({
      path: fileName,
      data: base64Data,
      directory: Directory.Data
    });
  
    // ⚙️ Sur le web, on garde webPath ; sur mobile, on génère une URL de lecture
    if (Capacitor.getPlatform() === 'web') {
      return {
        filepath: fileName,
        webviewPath: photo.webPath,
        location
      };
    } else {
      const fileUri = await Filesystem.getUri({
        directory: Directory.Data,
        path: fileName,
      });
      return {
        filepath: fileName,
        webviewPath: Capacitor.convertFileSrc(fileUri.uri),
        location
      };
    }
  }

  public toggleLike(photo: UserPhoto) {
    photo.liked = !photo.liked;
    this.savePhotos();
  }

  public getLikedPhotos(): UserPhoto[] {
    return this.photos.filter(photo => photo.liked);
  }

  private savePhotos() {
    Preferences.set({
      key: this.PHOTO_STORAGE,
      value: JSON.stringify(this.photos)
    });
  }

  private convertBlobToBase64 = (blob: Blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}
