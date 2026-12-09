import { useCallback, useRef, useState, type KeyboardEvent, type ClipboardEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import { BarcodeFormat, BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import { ru } from '../i18n/ru';

// Сканер (keyboard-wedge) «печатает» символы почти без пауз; человек — медленнее.
export const SCANNER_MAX_KEY_GAP_MS = 50;

export interface UseScannerOptions {
  allowManualBarcode: boolean;
  onScan: (code: string) => void;
  onManualRejected?: () => void;
  onCameraError?: (message: string) => void;
}

export function useScanner({
  allowManualBarcode,
  onScan,
  onManualRejected,
  onCameraError,
}: UseScannerOptions) {
  const keyTimes = useRef<number[]>([]);
  const [cameraScanning, setCameraScanning] = useState(false);
  const cameraAvailable = Capacitor.isNativePlatform();

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const input = e.currentTarget;
        const value = input.value.trim();
        const times = keyTimes.current;
        keyTimes.current = [];
        if (!value) return;
        let burst = times.length >= value.length;
        for (let i = 1; i < times.length; i += 1) {
          if (times[i] - times[i - 1] > SCANNER_MAX_KEY_GAP_MS) burst = false;
        }
        input.value = '';
        if (!allowManualBarcode && !burst) {
          onManualRejected?.();
          return;
        }
        onScan(value);
      } else if (e.key.length === 1) {
        keyTimes.current.push(e.timeStamp);
      }
    },
    [allowManualBarcode, onScan, onManualRejected],
  );

  const handlePaste = useCallback(
    (e: ClipboardEvent<HTMLInputElement>) => {
      if (!allowManualBarcode) e.preventDefault();
    },
    [allowManualBarcode],
  );

  const stopCamera = useCallback(async () => {
    await BarcodeScanner.removeAllListeners().catch(() => undefined);
    await BarcodeScanner.stopScan().catch(() => undefined);
    document.documentElement.classList.remove('camera-scanning');
    setCameraScanning(false);
  }, []);

  const scanWithCamera = useCallback(async () => {
    if (!cameraAvailable || cameraScanning) return;
    try {
      const { camera } = await BarcodeScanner.requestPermissions();
      if (camera !== 'granted' && camera !== 'limited') {
        onCameraError?.(ru.cameraPermissionDenied);
        return;
      }
      setCameraScanning(true);
      document.documentElement.classList.add('camera-scanning');
      await BarcodeScanner.addListener('barcodesScanned', (event) => {
        const code = event.barcodes[0]?.rawValue ?? event.barcodes[0]?.displayValue;
        void stopCamera().then(() => {
          if (code) onScan(code);
        });
      });
      await BarcodeScanner.startScan({
        formats: [BarcodeFormat.Ean13, BarcodeFormat.Code128],
      });
    } catch {
      await stopCamera();
      onCameraError?.(ru.cameraError);
    }
  }, [cameraAvailable, cameraScanning, onScan, onCameraError, stopCamera]);

  return { handleKeyDown, handlePaste, cameraAvailable, cameraScanning, scanWithCamera, stopCamera };
}