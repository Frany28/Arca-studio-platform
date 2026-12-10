import { useEffect, useRef, useState } from "react";

import { parseCoordinates } from "../pages/project-configuration/utils/projectConfigurationForm.js";
import { searchAddressSuggestions } from "../utils/geoapify.js";

/**
 * Resuelve automáticamente la dirección escrita a partir de coordenadas decimales (`lat, lng`)
 * mediante el reverse geocoding existente de Geoapify (`/api/geoapify/address-suggestions`).
 * Aplica debounce, cancela peticiones obsoletas con `AbortController` y solo se ejecuta cuando
 * `enabled` está activo y las coordenadas tienen un par decimal válido.
 *
 * @param {Object} [params={}] - Configuración de la resolución inversa.
 * @param {string} [params.coordinates=""] - Texto de coordenadas (`lat, lng`).
 * @param {number} [params.debounceMs=350] - Espera en milisegundos antes de consultar.
 * @param {boolean} [params.enabled=false] - Activa la búsqueda solo tras edición manual de coordenadas.
 * @param {(suggestion: {formattedAddress: string, placeId?: string|null, latitude: number, longitude: number}) => void} [params.onResolved]
 *   Callback invocado cuando se obtiene una dirección válida para las coordenadas vigentes.
 * @returns {{isResolving: boolean}} Estado de carga de la consulta inversa.
 */
export default function useReverseCoordinateAddress({
  coordinates = "",
  debounceMs = 350,
  enabled = false,
  onResolved,
} = {}) {
  const [resolvingQuery, setResolvingQuery] = useState("");
  const onResolvedRef = useRef(onResolved);
  useEffect(() => {
    onResolvedRef.current = onResolved;
  }, [onResolved]);

  const parsed = enabled ? parseCoordinates(String(coordinates || "")) : null;
  const canonicalQuery = parsed && parsed.latitude !== null && parsed.longitude !== null
    ? `${parsed.latitude}, ${parsed.longitude}`
    : "";

  useEffect(() => {
    if (!canonicalQuery) return undefined;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      setResolvingQuery(canonicalQuery);
      searchAddressSuggestions(canonicalQuery, { signal: controller.signal })
        .then((suggestions) => {
          if (controller.signal.aborted) return;
          setResolvingQuery("");
          const match = suggestions?.[0];
          if (match?.formattedAddress) onResolvedRef.current?.(match);
        })
        .catch((error) => {
          if (error.name === "AbortError" || controller.signal.aborted) return;
          setResolvingQuery("");
        });
    }, debounceMs);

    return () => {
      controller.abort();
      window.clearTimeout(timeoutId);
    };
  }, [canonicalQuery, debounceMs]);

  return { isResolving: Boolean(canonicalQuery) && resolvingQuery === canonicalQuery };
}
