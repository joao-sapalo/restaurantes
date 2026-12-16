'use client';
import { useBrand } from '../lib/brand';
import { Icon } from './icons';

/** Logótipo do restaurante (Definições → Restaurante); sem logótipo, o símbolo da marca. */
export function BrandMark({ className = '' }: { className?: string }) {
  const brand = useBrand();
  if (brand.logoUrl) {
    return <div className={`rail__brand rail__brand--logo ${className}`} title={brand.restaurant}><img src={brand.logoUrl} alt={brand.restaurant} /></div>;
  }
  return <div className={`rail__brand ${className}`} title={brand.brandName}><Icon d={brand.glyph} size={24} stroke={2} /></div>;
}
