import { useEffect, useState } from 'react';
import { CarSelection } from './components/CarSelection';
import { MainMenu } from './components/MainMenu';
import { Navigation } from './components/Navigation';
import { RaceLoadingPlaceholder } from './components/RaceLoadingPlaceholder';
import { RacePreview } from './components/RacePreview';
import { TrackSelection } from './components/TrackSelection';
import { CARS, getCarById } from './game/cars';
import { TRACKS } from './game/tracks';
import { GameSettings, PageId } from './game/types';

const SETTINGS_KEY = 'pv_settings_v1';

const DEFAULT_SETTINGS: GameSettings = {
  graphicsQuality: 'high',
  resolutionScale: 1,
  cameraSensitivity: 1,
  masterVolume: 80,
  sfxVolume: 85,
  musicVolume: 60,
};

function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<PageId>('menu');
  const [selectedCarId, setSelectedCarId] = useState<string>(CARS[2].id); // Apex V10 GT3 Corsa hero default
  const [selectedTrackId, setSelectedTrackId] = useState<string>(TRACKS[0].id); // Neo Tokyo Expressway
  const [laps, setLaps] = useState<number>(2);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  const selectedCar = getCarById(selectedCarId);
  const selectedTrack = TRACKS.find((t) => t.id === selectedTrackId) ?? TRACKS[0];

  const handleBack = () => {
    if (currentPage === 'cars') setCurrentPage('menu');
    else if (currentPage === 'tracks') setCurrentPage('cars');
    else if (currentPage === 'preview') setCurrentPage('tracks');
    else if (currentPage === 'loading') setCurrentPage('preview');
  };

  if (currentPage === 'menu') {
    return (
      <MainMenu
        settings={settings}
        onUpdateSettings={setSettings}
        onPlayRace={() => setCurrentPage('cars')}
      />
    );
  }

  return (
    <div className="w-screen h-screen overflow-hidden flex flex-col bg-[#060a12] text-slate-100 select-none">
      <Navigation
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        onBack={handleBack}
        selectedCarName={selectedCar.name}
        selectedTrackName={currentPage === 'cars' ? undefined : selectedTrack.name}
      />

      {currentPage === 'cars' && (
        <CarSelection
          selectedCarId={selectedCarId}
          cameraSensitivity={settings.cameraSensitivity}
          onSelectCar={setSelectedCarId}
          onConfirmCar={() => setCurrentPage('tracks')}
        />
      )}

      {currentPage === 'tracks' && (
        <TrackSelection
          selectedTrackId={selectedTrackId}
          cameraSensitivity={settings.cameraSensitivity}
          onSelectTrack={setSelectedTrackId}
          onContinueToPreview={() => setCurrentPage('preview')}
        />
      )}

      {currentPage === 'preview' && (
        <RacePreview
          selectedCarId={selectedCarId}
          selectedTrackId={selectedTrackId}
          laps={laps}
          cameraSensitivity={settings.cameraSensitivity}
          onChangeLaps={setLaps}
          onChangeCar={() => setCurrentPage('cars')}
          onChangeTrack={() => setCurrentPage('tracks')}
          onBackToMenu={() => setCurrentPage('menu')}
          onStartRace={() => setCurrentPage('loading')}
        />
      )}

      {currentPage === 'loading' && (
        <RaceLoadingPlaceholder
          selectedCarId={selectedCarId}
          selectedTrackId={selectedTrackId}
          laps={laps}
          onBackToPreview={() => setCurrentPage('preview')}
          onBackToMenu={() => setCurrentPage('menu')}
        />
      )}
    </div>
  );
}
