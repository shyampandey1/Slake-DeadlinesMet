
"use client";

import { useState, useEffect, useCallback } from 'react';

const WEATHER_LOCATION_KEY = 'weather_location';
const WEATHER_UNIT_KEY = 'weather_unit';
const WEATHER_DATA_CACHE_KEY = 'weather_cached_data_v1';
const API_KEY = process.env.NEXT_PUBLIC_OPENWEATHERMAP_API_KEY;

type Unit = 'C' | 'F';

export function useWeather() {
  const [location, setLocationState] = useState<string>('');
  const [unit, setUnitState] = useState<Unit>('C');
  const [weatherData, setWeatherData] = useState<{ temp: number; code: number; name?: string } | null>(null);
  const [loading, setLoading] = useState(true);

  // Load from localStorage on initial render (including cached weather for offline availability)
  useEffect(() => {
    try {
        const cachedWeather = localStorage.getItem(WEATHER_DATA_CACHE_KEY);
        if (cachedWeather) {
          const parsed = JSON.parse(cachedWeather);
          if (parsed && typeof parsed.temp === 'number' && typeof parsed.code === 'number') {
            setWeatherData({ temp: parsed.temp, code: parsed.code, name: parsed.name });
            setLoading(false);
          }
        }

        const storedLocation = localStorage.getItem(WEATHER_LOCATION_KEY);
        if (storedLocation) setLocationState(storedLocation);
        else setLocationState('Auto'); // Marker for first-time auto-detection

        const storedUnit = localStorage.getItem(WEATHER_UNIT_KEY) as Unit;
        if (storedUnit) setUnitState(storedUnit);
    } catch (e) {
        console.warn("Could not access localStorage for weather settings.");
        setLocationState('Delhi, India'); // Fallback
    }
  }, []);
  
  const setLocation = useCallback((newLocation: string) => {
    setLocationState(newLocation);
    try {
        localStorage.setItem(WEATHER_LOCATION_KEY, newLocation);
    } catch (e) {
        console.warn("Could not access localStorage for weather settings.");
    }
  }, []);

  const setUnit = useCallback((newUnit: Unit) => {
    setUnitState(newUnit);
    try {
        localStorage.setItem(WEATHER_UNIT_KEY, newUnit);
    } catch (e) {
        console.warn("Could not access localStorage for weather settings.");
    }
  }, []);

  const fetchWeather = useCallback(async (lat: number, lon: number, cityName?: string) => {
    if (!API_KEY || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        setLoading(false);
        return;
    }
    setLoading(true);
    try {
      const units = unit === 'C' ? 'metric' : 'imperial';
      const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=${units}`;
      const response = await fetch(url);
      const data = await response.json();
      
      if (response.ok) {
        const nextWeather = {
          temp: Math.round(data.main.temp),
          code: data.weather[0].id,
          name: cityName || data.name
        };
        setWeatherData(nextWeather);
        try {
          localStorage.setItem(WEATHER_DATA_CACHE_KEY, JSON.stringify({ ...nextWeather, updatedAt: Date.now() }));
        } catch {}
      } else {
        console.error("Failed to fetch weather data:", data.message);
      }
    } catch (error) {
      console.error("Failed to fetch weather data:", error);
    } finally {
      setLoading(false);
    }
  }, [unit]);

  const fetchCoordinates = useCallback(async (loc: string) => {
    if (!API_KEY || !loc || loc === 'Auto' || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        setLoading(false);
        return;
    }
    setLoading(true);
    try {
      const response = await fetch(`https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(loc)}&limit=1&appid=${API_KEY}`);
      const data = await response.json();
      if (data && data.length > 0) {
        const { lat, lon, name } = data[0];
        fetchWeather(lat, lon, name);
      } else {
          setLoading(false);
          console.error("Location not found");
      }
    } catch (error) {
      setLoading(false);
      console.error("Failed to fetch coordinates:", error);
    }
  }, [fetchWeather]);

  const fetchWeatherByCoords = useCallback(async (lat: number, lon: number) => {
    try {
        // Try reverse geocoding to get city name
        const geoUrl = `https://api.openweathermap.org/geo/1.0/reverse?lat=${lat}&lon=${lon}&limit=1&appid=${API_KEY}`;
        const geoRes = await fetch(geoUrl);
        const geoData = await geoRes.json();
        const cityName = (geoData && geoData.length > 0) ? geoData[0].name : undefined;
        
        if (cityName && location === 'Auto') {
            setLocation(cityName);
        }
        
        await fetchWeather(lat, lon, cityName);
    } catch (e) {
        await fetchWeather(lat, lon);
    }
  }, [fetchWeather, location, setLocation]);

  const fetchWeatherForCurrentUserLocation = useCallback(() => {
    if (typeof window !== 'undefined' && navigator.geolocation) {
      setLoading(true);
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          fetchWeatherByCoords(latitude, longitude);
        },
        (error) => {
          console.error("Geolocation error:", error);
          // Only overwrite if explicitly in Auto/empty mode
          if (location === 'Auto' || !location) {
            // Keep Auto marker in state but load Delhi weather as default
            fetchCoordinates('Delhi, India');
          } else {
            fetchCoordinates(location);
          }
        },
        { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 }
      );
    } else {
        if (location === 'Auto' || !location) fetchCoordinates('Delhi, India');
        else fetchCoordinates(location);
    }
  }, [fetchWeatherByCoords, fetchCoordinates, location, setLocation]);

  useEffect(() => {
    const refreshIfOnline = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (location === 'Auto' || location === 'Current Location') {
        fetchWeatherForCurrentUserLocation();
      } else if (location) {
        fetchCoordinates(location);
      }
    };

    refreshIfOnline();
    window.addEventListener('app-online-sync', refreshIfOnline);
    return () => window.removeEventListener('app-online-sync', refreshIfOnline);
  }, [location, unit, fetchCoordinates, fetchWeatherForCurrentUserLocation]);

  return { location, setLocation, unit, setUnit, weatherData, loading, fetchWeatherForCurrentUserLocation };
}
