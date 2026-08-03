import { useEffect, useRef } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { gsap } from "gsap";

export const Route = createFileRoute("/")({
  component: LandingPage,
});

function LandingPage() {
  const landingRoot = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = landingRoot.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const context = gsap.context(() => {
      const entrance = gsap.timeline({
        defaults: {
          duration: 0.52,
          ease: "power3.out",
        },
      });

      entrance.from("[data-landing-enter]", {
        autoAlpha: 0,
        clearProps: "opacity,visibility,transform",
        stagger: 0.07,
        y: 14,
      });
    }, root);

    return () => context.revert();
  }, []);

  return (
    <main className="landing-shell" ref={landingRoot}>
      <div className="landing-frame">
        <header className="landing-header" data-landing-enter>
          <div className="landing-header__identity">
            <span className="landing-header__mark" aria-hidden="true">
              FX
            </span>
            <div>
              <span className="landing-header__name">Loyverse Conversor</span>
              <span className="landing-header__descriptor">
                Exchange Control Ledger · USD → VES
              </span>
            </div>
          </div>
          <Link className="landing-header__link" to="/conversor">
            Abrir conversor
          </Link>
        </header>

        <section aria-labelledby="landing-hero-title" className="landing-hero">
          <div className="landing-hero__copy" data-landing-enter>
            <p className="landing-eyebrow">Control de precios · USD → VES</p>
            <h1 className="landing-hero__title" id="landing-hero-title">
              Precios USD a bolívares, calculados y sincronizados con Loyverse
            </h1>
            <p className="landing-hero__description">
              Guardá costos y precios en dólares, aplicá la tasa BCV del día, previsualizá los
              precios en VES al instante, y publicá cambios de forma segura y controlada. Sin
              cálculos manuales ni errores de conversión.
            </p>
            <div className="landing-hero__actions">
              <Link className="button button--primary landing-hero__cta" to="/conversor">
                Abrir el conversor
              </Link>
              <p className="landing-hero__note">
                USD es la fuente de edición. VES se muestra como vista previa hasta confirmar.
              </p>
            </div>
          </div>

          <figure
            aria-labelledby="landing-docket-title"
            className="landing-docket"
            data-landing-enter
          >
            <div className="landing-docket__header">
              <div>
                <p className="landing-docket__kicker">Docket de conversión</p>
                <h2 id="landing-docket-title">Una variante, una cuenta visible</h2>
              </div>
              <span className="landing-docket__stamp">Ejemplo sintético</span>
            </div>
            <figcaption className="landing-docket__caption">
              Datos de demostración para mostrar la relación entre costo, precio, margen y tasa. No
              provienen de tu catálogo.
            </figcaption>
            <div className="landing-docket__body">
              <table className="landing-docket__table">
                <caption className="sr-only">
                  Conversión sintética de una variante desde USD a VES
                </caption>
                <tbody>
                  <tr>
                    <th scope="row">Costo (USD)</th>
                    <td>$ 4,80</td>
                  </tr>
                  <tr>
                    <th scope="row">Precio (USD)</th>
                    <td>$ 7,50</td>
                  </tr>
                  <tr>
                    <th scope="row">Tasa BCV USD/VES</th>
                    <td>130,45</td>
                  </tr>
                  <tr>
                    <th scope="row">Margen sobre precio</th>
                    <td>36,00 %</td>
                  </tr>
                  <tr className="landing-docket__derived">
                    <th scope="row">Costo calculado (VES)</th>
                    <td>Bs. 626,16</td>
                  </tr>
                  <tr className="landing-docket__derived">
                    <th scope="row">Precio calculado (VES)</th>
                    <td>Bs. 978,38</td>
                  </tr>
                </tbody>
              </table>
              <p className="landing-docket__equation">
                <span>Precio USD</span>
                <strong>7,50 × 130,45</strong>
                <span aria-hidden="true">=</span>
                <strong>Bs. 978,38</strong>
              </p>
            </div>
          </figure>
        </section>

        <section aria-labelledby="landing-workflow-title" className="landing-workflow">
          <div className="landing-section-intro" data-landing-enter>
            <p className="landing-section-kicker">Procedimiento operativo</p>
            <h2 className="landing-workflow__title" id="landing-workflow-title">
              Tres pasos, control total
            </h2>
            <p className="landing-section-description">
              La operación mantiene separadas la fuente editable en USD, la vista previa calculada
              en VES y la publicación confirmada.
            </p>
          </div>

          <ol className="landing-workflow__list">
            <li className="landing-workflow__item" data-landing-enter>
              <span aria-hidden="true" className="landing-workflow__number">
                01
              </span>
              <div>
                <h3 className="landing-workflow__step-title">Tasa del día</h3>
                <p className="landing-workflow__step-text">
                  Ingresá la tasa oficial BCV USD/VES. El sistema recalcula automáticamente todos
                  los precios de vista previa con esa tasa. Cambiás la tasa, cambia todo.
                </p>
              </div>
              <p className="landing-workflow__control">
                <strong>Se controla</strong>
                La fecha, la tasa guardada y el origen de la conversión.
              </p>
            </li>

            <li className="landing-workflow__item" data-landing-enter>
              <span aria-hidden="true" className="landing-workflow__number">
                02
              </span>
              <div>
                <h3 className="landing-workflow__step-title">Valores en USD</h3>
                <p className="landing-workflow__step-text">
                  Importá tu catálogo desde Loyverse, completá costos y precios en dólares por
                  producto o categoría, y aplicá márgenes de ganancia con un porcentaje
                  configurable.
                </p>
              </div>
              <p className="landing-workflow__control">
                <strong>Se controla</strong>
                Qué valores están completos, editados y listos para revisar.
              </p>
            </li>

            <li className="landing-workflow__item" data-landing-enter>
              <span aria-hidden="true" className="landing-workflow__number">
                03
              </span>
              <div>
                <h3 className="landing-workflow__step-title">Sincronización</h3>
                <p className="landing-workflow__step-text">
                  Revisá qué productos cambiaron, confirmá la publicación, y monitoreá el resultado
                  de cada envío a Loyverse. Solo se sincroniza lo que modificaste — sin re-enviar
                  todo el catálogo.
                </p>
              </div>
              <p className="landing-workflow__control">
                <strong>Se controla</strong>
                La confirmación explícita y el resultado secuencial de cada envío.
              </p>
            </li>
          </ol>
        </section>

        <section aria-labelledby="landing-cta-title" className="landing-cta" data-landing-enter>
          <div>
            <p className="landing-section-kicker">Siguiente registro</p>
            <h2 id="landing-cta-title">Llevá el procedimiento a tu catálogo</h2>
            <p>
              Abrí el conversor para cargar la tasa del día, revisar tus valores en USD y decidir
              qué cambios confirmar.
            </p>
          </div>
          <Link className="button button--primary" to="/conversor">
            Empezar con el conversor
          </Link>
        </section>

        <footer className="landing-footer">
          <span>Exchange Control Ledger · USD → VES</span>
          <Link className="button button--secondary" to="/conversor">
            Ir al conversor →
          </Link>
        </footer>
      </div>
    </main>
  );
}
