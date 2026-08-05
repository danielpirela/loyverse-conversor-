import { useRegisterSW } from "virtual:pwa-register/react";
import { useEffect, useRef } from "react";
import { sileo } from "sileo";

const UPDATE_INTERVAL_MS = 60 * 60 * 1000;

export function PwaUpdater() {
  const updateInterval = useRef<number | null>(null);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisteredSW(_serviceWorkerUrl, registration) {
      if (!registration) return;

      updateInterval.current = window.setInterval(() => {
        void registration.update();
      }, UPDATE_INTERVAL_MS);
    },
    onRegisterError(error) {
      console.error("Service worker registration failed.", error);
    },
  });

  useEffect(() => {
    return () => {
      if (updateInterval.current !== null) {
        window.clearInterval(updateInterval.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!needRefresh) return;

    const notificationId = sileo.action({
      title: "Update available",
      description: "Reload when convenient to use the latest version.",
      duration: null,
      button: {
        title: "Reload now",
        onClick: () => {
          sileo.dismiss(notificationId);
          void updateServiceWorker(true).catch(() => {
            setNeedRefresh(false);
            sileo.error({
              title: "Update failed",
              description: "Reload the page manually to try again.",
            });
          });
        },
      },
    });

    return () => sileo.dismiss(notificationId);
  }, [needRefresh, setNeedRefresh, updateServiceWorker]);

  return null;
}
