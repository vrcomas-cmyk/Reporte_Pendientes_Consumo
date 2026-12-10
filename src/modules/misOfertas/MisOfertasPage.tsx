import { useCallback, useEffect, useState } from 'react';
import { ReportPage, PageHeader } from '@/components/layout/report';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useFacturacionLibros } from '@/modules/analytics/useFacturacionLibros';
import { useConocimientoStore } from '@/store/conocimientoStore';
import { listarEnvios } from '@/services/envioOfertasService';
import type { Envio } from '@/core/envioOfertas';
import type { Oferta } from '@/core/types';
import { GenerarOfertas } from '@/modules/ofertasTraslados/GenerarOfertas';
import { SeguimientoOfertas } from '@/modules/ofertasTraslados/SeguimientoOfertas';
import { Envios } from '@/modules/ofertasTraslados/Envios';
import { InventarioOfertas } from './InventarioOfertas';
import { AvisosOfertas } from './AvisosOfertas';
import { listarAvisos } from '@/services/avisosOfertasService';
import { abiertos, type Aviso } from '@/core/avisosOfertas';
import { useAvisosStore } from '@/store/avisosStore';
import type { ItemCarrito } from '@/core/carritoOferta';

const sinTraslado = (_o: Oferta) => undefined;

/** Módulo del ejecutivo: inventario general de ofertas → oferta por cliente (liga o Excel) → su propio seguimiento. Todo sale de los datos que la app ya recorta por zona. */
export function MisOfertasPage() {
  useFacturacionLibros();
  const [tab, setTab] = useState('inventario');
  const [envios, setEnvios] = useState<Envio[]>([]);
  // Lo elegido en el inventario se conserva al cambiar de pestaña.
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const recargarAvisos = useCallback(() => { void listarAvisos().then((l) => { setAvisos(l); useAvisosStore.getState().poner(abiertos(l)); }).catch(() => undefined); }, []);
  const [carrito, setCarrito] = useState<ItemCarrito[]>([]);
  const cargar = useCallback(() => { void listarEnvios().then(setEnvios).catch(() => undefined); }, []);
  // Las respuestas de las ligas llegan al servidor sin pasar por la app: se releen al cambiar de pestaña.
  useEffect(() => { cargar(); recargarAvisos(); if (tab === 'seguimiento') void useConocimientoStore.getState().recargarOfertas(); }, [tab, cargar, recargarAvisos]);

  return (
    <ReportPage>
      <PageHeader title="Mis ofertas" subtitle="Lo que hay para ofrecer, por cliente. Manda la liga o el Excel y da seguimiento a las respuestas." />
      <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
        <TabsList className="self-start">
          <TabsTrigger value="inventario">Inventario de ofertas</TabsTrigger>
          <TabsTrigger value="cliente">Por cliente</TabsTrigger>
          <TabsTrigger value="envios">Mis envíos</TabsTrigger>
          <TabsTrigger value="seguimiento">Respuestas y seguimiento</TabsTrigger>
          <TabsTrigger value="avisos">Avisos{abiertos(avisos) ? ` · ${abiertos(avisos)}` : ''}</TabsTrigger>
        </TabsList>
        <TabsContent value="inventario" className="min-h-0 flex-1"><InventarioOfertas envios={envios} carrito={carrito} setCarrito={setCarrito} avisos={avisos} recargarAvisos={recargarAvisos} /></TabsContent>
        <TabsContent value="cliente" className="min-h-0 flex-1"><GenerarOfertas soloClientes onRegistradas={() => setTab('seguimiento')} /></TabsContent>
        <TabsContent value="envios" className="min-h-0 flex-1"><Envios soloMios /></TabsContent>
        <TabsContent value="seguimiento" className="min-h-0 flex-1"><SeguimientoOfertas soloMios onPrepararTraslado={sinTraslado} /></TabsContent>
        <TabsContent value="avisos" className="min-h-0 flex-1"><AvisosOfertas avisos={avisos} recargar={recargarAvisos} /></TabsContent>
      </Tabs>
    </ReportPage>
  );
}
