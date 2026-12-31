// Modo compacto de las pantallas de «Mi cuenta» (2.9.25): dentro del visor del perfil (el cuadro
// lila de la derecha en el PC y la ventanita del panel) cada pantalla va sin su título grande y
// con las rejillas en columnas que caben en el cuadro, no en la pantalla entera.
import { createContext, useContext } from 'react';

export const CompactoContext = createContext(false);
export const useCompacto = () => useContext(CompactoContext);
