'use client';
import { MenuApp } from '../components/MenuApp';
import type { DemoData } from '@mesaviva/menu-core';
import data from '../demo/data.json'; // em .demo/src/app/page.tsx e em src/demo/page.tsx

/** Menu de demonstração: abre sem servidor, com os pratos guardados no próprio site. */
export default function DemoPage() {
  return <MenuApp tenant="abt-restaurante" tableToken="demo" demo={data as unknown as DemoData} />;
}
