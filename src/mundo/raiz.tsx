// Entrada de la fábrica de «Mundo Quiz».
import React from "react";
import { Composition, registerRoot } from "remotion";
import { Mundo, tiempos } from "./Mundo";
import muestra from "./muestra.json";

const Raiz: React.FC = () => (
  <Composition id="MundoQuiz" component={Mundo} fps={30} width={1080} height={1920}
    durationInFrames={tiempos((muestra as any).d).total} defaultProps={muestra as any}
    calculateMetadata={({ props }) => ({ durationInFrames: tiempos((props as any).d).total })} />
);

registerRoot(Raiz);
