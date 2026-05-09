
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
/**
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import React, {useCallback, useState, useEffect, useRef} from 'react';

import ControlTray from './components/ControlTray';
import ErrorScreen from './components/ErrorScreen';
import StreamingConsole from './components/streaming-console/StreamingConsole';
import LandingPage from './components/LandingPage';
import Sidebar from './components/Sidebar';
import { LiveAPIProvider } from './contexts/LiveAPIContext';
// FIX: Correctly import APIProvider as a named export.
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import { Map3D, Map3DCameraProps} from './components/map-3d';
import { useMapStore } from './lib/state';
import { MapController } from './lib/map-controller';
import { AnimatePresence, motion } from 'motion/react';

// FIX: Always use process.env.API_KEY according to the GenAI SDK guidelines.
const API_KEY = process.env.API_KEY as string;
if (typeof API_KEY !== 'string') {
  throw new Error(
    'Missing required environment variable: API_KEY'
  );
}

const INITIAL_VIEW_PROPS = {
  center: {
    lat: 41.8739368,
    lng: -87.6372648,
    altitude: 1000
  },
  range: 3000,
  heading: 0,
  tilt: 30,
  roll: 0
};

/**
 * The main application component. It serves as the primary view controller,
 * orchestrating the layout of UI components and reacting to global state changes
 * to update the 3D map.
 */
function AppComponent() {
  const [map, setMap] = useState<google.maps.maps3d.Map3DElement | null>(null);
  const placesLib = useMapsLibrary('places');
  const geocodingLib = useMapsLibrary('geocoding');
  const [geocoder, setGeocoder] = useState<google.maps.Geocoder | null>(null);
  const [viewProps, setViewProps] = useState(INITIAL_VIEW_PROPS);
  // Subscribe to marker and camera state from the global Zustand store.
  const { markers, cameraTarget, setCameraTarget, preventAutoFrame } = useMapStore();
  const mapController = useRef<MapController | null>(null);

  const maps3dLib = useMapsLibrary('maps3d');
  const elevationLib = useMapsLibrary('elevation');

  const [isAppStarted, setIsAppStarted] = useState(false);

  const consolePanelRef = useRef<HTMLDivElement>(null);
  const controlTrayRef = useRef<HTMLElement>(null);
  // Padding state is used to ensure map content isn't hidden by UI elements.
  const [padding, setPadding] = useState<[number, number, number, number]>([0.05, 0.05, 0.05, 0.05]);

  // Effect: Instantiate the Geocoder once the library is loaded.
  useEffect(() => {
    if (geocodingLib) {
      setGeocoder(new geocodingLib.Geocoder());
    }
  }, [geocodingLib]);

  // Effect: Instantiate the MapController.
  useEffect(() => {
    if (map && maps3dLib && elevationLib) {
      mapController.current = new MapController({
        map,
        maps3dLib,
        elevationLib,
      });
    }
    return () => {
      mapController.current = null;
    };
  }, [map, maps3dLib, elevationLib]);

  // Effect: Calculate responsive padding.
  useEffect(() => {
    const calculatePadding = () => {
      const consoleEl = consolePanelRef.current;
      const vw = window.innerWidth;

      if (!consoleEl) return;

      const isMobile = window.matchMedia('(max-width: 768px)').matches;
      
      const top = 0.02;
      const right = 0.02;
      let bottom = 0.02;
      let left = 0.02;

      if (!isMobile) {
          left = (consoleEl.offsetWidth / vw) + 0.02;
      } else {
          bottom = 0.3; // Give room for console on mobile
      }
      
      setPadding([top, right, bottom, left]);
    };

    const observer = new ResizeObserver(calculatePadding);
    if (consolePanelRef.current) observer.observe(consolePanelRef.current);

    window.addEventListener('resize', calculatePadding);
    const timeoutId = setTimeout(calculatePadding, 100);

    return () => {
        window.removeEventListener('resize', calculatePadding);
        observer.disconnect();
        clearTimeout(timeoutId);
    };
  }, []);

  const handleStartApp = () => {
    setIsAppStarted(true);
  };
  
  useEffect(() => {
    if (map) {
      const banner = document.querySelector('.vAygCK-api-load-alpha-banner') as HTMLElement;
      if (banner) banner.style.display = 'none';
    }
  }, [map]);


  useEffect(() => {
    if (!mapController.current) return;

    const controller = mapController.current;
    controller.clearMap();

    if (markers.length > 0) {
      controller.addMarkers(markers);
    }
    
    const markerPositions = markers.map(m => m.position);
    const allEntities = [...markerPositions].map(p => ({ position: p }));

    if (allEntities.length > 0 && !preventAutoFrame) {
      controller.frameEntities(allEntities, padding);
    }
  }, [markers, padding, preventAutoFrame]);


  useEffect(() => {
    if (cameraTarget && mapController.current) {
      mapController.current.flyTo(cameraTarget);
      setCameraTarget(null);
      useMapStore.getState().setPreventAutoFrame(false);
    }
  }, [cameraTarget, setCameraTarget]);


  const handleCameraChange = useCallback((props: Map3DCameraProps) => {
      setViewProps(oldProps => ({...oldProps, ...props}));
    }, []);

  return (
    <LiveAPIProvider 
      apiKey={API_KEY} 
      map={map} 
      placesLib={placesLib}
      elevationLib={elevationLib}
      geocoder={geocoder}
      padding={padding}
    >
        <AnimatePresence>
          {!isAppStarted && (
            <motion.div
              key="landing"
              initial={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.8, ease: "easeInOut" }}
              className="fixed inset-0 z-[100]"
            >
              <LandingPage onStart={handleStartApp} />
            </motion.div>
          )}
        </AnimatePresence>

        <ErrorScreen />
        <Sidebar />
        
        <main className="relative h-screen w-screen bg-black overflow-hidden flex flex-col md:flex-row">
          {/* Main Map Background */}
          <div className="absolute inset-0 z-0">
              <Map3D
                ref={element => setMap(element ?? null)}
                onCameraChange={handleCameraChange}
                {...viewProps}>
              </Map3D>
          </div>

          {/* Foreground Overlay */}
          <div className="relative z-10 flex flex-col h-full w-full pointer-events-none p-4 md:p-6">
            <div 
              ref={consolePanelRef}
              className="flex flex-col h-[40%] md:h-full w-full md:w-[450px] pointer-events-auto glass-card overflow-hidden shadow-2xl"
            >
              <div className="p-4 border-b border-white/10 flex items-center gap-3">
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                <h2 className="text-sm font-display font-semibold tracking-tight">Active Session</h2>
                <div className="ml-auto text-[10px] font-mono text-white/20 uppercase tracking-widest">Maps Live</div>
              </div>

              <div className="flex-1 overflow-hidden">
                <StreamingConsole />
              </div>

              <div className="p-4 bg-black/40 border-t border-white/10">
                <ControlTray trayRef={controlTrayRef} />
              </div>
            </div>
          </div>
        </main>
    </LiveAPIProvider>
  );
}



/**
 * Main application component that provides a streaming interface for Live API.
 * Manages video streaming state and provides controls for webcam/screen capture.
 */
function App() {
  return (
    <div className="App">
    <APIProvider
                version={'alpha'}
                apiKey={'AIzaSyCYTvt7YMcKjSNTnBa42djlndCeDvZHkr0'}
                solutionChannel={"gmp_aistudio_itineraryapplet_v1.0.0"}>  
      <AppComponent />
    </APIProvider>

    </div>
  );
}

export default App;
