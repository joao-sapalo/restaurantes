'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Shell, Toast } from '../../components/Shell';
import { categoryIcon, Icon, type IconName } from '../../components/icons';
import { api, canManage, kz, type AdminCategory, type ProductRow } from '../../lib/api';
import { useSession } from '../../lib/session';

type FilterId = 'all' | 'on' | 'off' | 'noprice' | 'nophoto' | 'no3d';
const FILTERS: Array<{ id: FilterId; label: string; test: (p: ProductRow) => boolean }> = [
  { id: 'all', label: 'Todos', test: () => true },
  { id: 'on', label: 'À venda', test: (p) => p.available },
  { id: 'off', label: 'Esgotados', test: (p) => !p.available && p.price > 0 },
  { id: 'noprice', label: 'Sem preço', test: (p) => p.price === 0 },
  { id: 'nophoto', label: 'Sem foto', test: (p) => !p.hasPhoto },
  { id: 'no3d', label: 'Sem 3D', test: (p) => !p.has3d },
];
/** Filtros que podem vir no URL (ex.: alerta do painel). */
const URL_FILTERS: Record<string, FilterId> = { 'sem-preco': 'noprice', esgotados: 'off', 'a-venda': 'on', 'sem-foto': 'nophoto', 'sem-3d': 'no3d' };

function mediaBadges(p: ProductRow): Array<{ label: string; icon: IconName; has: boolean; title: string }> {
  return [
    { label: 'Foto', icon: 'photo', has: p.hasPhoto, title: 'foto' },
    { label: 'Vídeo', icon: 'video', has: p.hasVideo, title: 'vídeo' },
    { label: '3D', icon: 'cube', has: p.has3d, title: 'modelo 3D' },
  ];
}

export default function ProdutosPage() {
  const { session, handleError } = useSession();
  const router = useRouter();
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [products, setProducts] = useState<ProductRow[] | null>(null);
  const [cat, setCat] = useState<string>('all');
  const [filter, setFilter] = useState<FilterId>('all');
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newCat, setNewCat] = useState<string | null>(null);

  const flash = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3000);
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await api.products();
      setCategories(r.categories);
      setProducts(r.products);
      setError(null);
    } catch (e) {
      setError(handleError(e) || null);
    }
  }, [handleError]);

  useEffect(() => {
    const f = new URLSearchParams(window.location.search).get('filtro');
    if (f && URL_FILTERS[f]) setFilter(URL_FILTERS[f]);
  }, []);
  useEffect(() => {
    if (session && canManage(session.staff.role)) void load();
  }, [session, load]);

  const catName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const q = query.trim().toLowerCase();
  const inCat = useMemo(
    () => (products ?? []).filter((p) => (cat === 'all' || p.categoryId === cat) && (!q || p.name.toLowerCase().includes(q) || (p.code ?? '').toLowerCase().includes(q))),
    [products, cat, q],
  );
  const shown = inCat.filter(FILTERS.find((f) => f.id === filter)!.test);

  async function toggle(p: ProductRow) {
    const next = !p.available;
    // Um prato sem preço não se vende: leva à ficha para o indicar
    if (next && p.price === 0) {
      flash(`Indique o preço de ${p.name} antes de o pôr à venda.`);
      router.push(`/produtos/${p.id}`);
      return;
    }
    setProducts((list) => list?.map((x) => (x.id === p.id ? { ...x, available: next } : x)) ?? null);
    try {
      await api.setAvailable(p.id, next);
      flash(next ? `${p.name} está à venda.` : `${p.name} marcado como esgotado.`);
    } catch (e) {
      setProducts((list) => list?.map((x) => (x.id === p.id ? { ...x, available: p.available } : x)) ?? null);
      flash(handleError(e) || 'Não foi possível alterar.');
    }
  }

  async function addCategory(e: FormEvent) {
    e.preventDefault();
    const name = (newCat ?? '').trim();
    if (name.length < 2) return;
    try {
      const c = await api.createCategory(name);
      setCategories((cs) => [...cs, c]);
      setNewCat(null);
      setCat(c.id);
      flash(`Categoria "${c.name}" criada.`);
    } catch (err) {
      flash(handleError(err) || 'Não foi possível criar a categoria.');
    }
  }

  if (!session) return null;
  if (!canManage(session.staff.role)) {
    return (
      <Shell active="produtos" title="Produtos">
        <div className="page"><p className="empty">O cadastro de produtos é só para o dono e o gerente.</p></div>
      </Shell>
    );
  }

  const total = products?.length ?? 0;
  const soldOut = products?.filter((p) => !p.available).length ?? 0;
  const with3d = products?.filter((p) => p.has3d).length ?? 0;
  const subtitle = products ? `${total} produtos · ${categories.length} categorias · ${soldOut} esgotado${soldOut === 1 ? '' : 's'}` : 'A carregar…';

  const actions = (
    <>
      <label className="searchbox">
        <Icon name="search" size={18} />
        <span className="sr-only">Procurar produto</span>
        <input type="search" placeholder="Procurar por nome ou código" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <Link href="/produtos/novo" className="btn btn--primary">
        <Icon name="plus" size={18} stroke={2.4} />
        Novo produto
      </Link>
    </>
  );

  return (
    <Shell active="produtos" title="Produtos" subtitle={subtitle} actions={actions}>
      <div className="page">
        {error && <div className="alert alert--error" role="alert">{error}</div>}
        <div className="prod-layout">
          <aside aria-labelledby="h-cats" className="cat-list">
            <h2 id="h-cats">Categorias</h2>
            <button type="button" className="cat-item" aria-pressed={cat === 'all'} onClick={() => setCat('all')}>
              <Icon name="list" size={18} />
              <span>Todos os produtos</span>
              <span>{total}</span>
            </button>
            {categories.map((c) => (
              <button key={c.id} type="button" className="cat-item" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
                <Icon name={categoryIcon(c.name)} size={18} />
                <span>{c.name}</span>
                <span>{products?.filter((p) => p.categoryId === c.id).length ?? c.count}</span>
              </button>
            ))}
            {newCat === null ? (
              <button type="button" className="dashed-btn" onClick={() => setNewCat('')}>+ Nova categoria</button>
            ) : (
              <form onSubmit={addCategory} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
                <label className="field">
                  Nome da categoria
                  <input className="input" autoFocus maxLength={40} value={newCat} onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setNewCat(null)} />
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn--sm" style={{ flex: 1 }} onClick={() => setNewCat(null)}>Cancelar</button>
                  <button type="submit" className="btn btn--primary btn--sm" style={{ flex: 1 }} disabled={newCat.trim().length < 2}>Criar</button>
                </div>
              </form>
            )}
          </aside>

          <section aria-label="Lista de produtos" className="prod-main">
            <div role="radiogroup" aria-label="Filtrar" className="filters">
              {FILTERS.map((f) => (
                <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} className="filter" onClick={() => setFilter(f.id)}>
                  {f.label} <span>{inCat.filter(f.test).length}</span>
                </button>
              ))}
            </div>

            <div className="table-card">
              {!products ? (
                <div className="skeleton" style={{ margin: 16, minHeight: 300 }} />
              ) : (
                <table className="tbl">
                  <thead>
                    <tr>
                      <th scope="col" style={{ width: '34%' }}>Produto</th>
                      <th scope="col" style={{ width: '13%' }}>Categoria</th>
                      <th scope="col" className="r" style={{ width: '12%' }}>Preço</th>
                      <th scope="col" style={{ width: '21%' }}>Média no menu</th>
                      <th scope="col" style={{ width: '12%' }}>À venda</th>
                      <th scope="col" className="r" style={{ width: '8%' }}><span className="sr-only">Acções</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((p) => {
                      const sub = [
                        p.code,
                        p.optionGroups ? `${p.optionGroups} grupo${p.optionGroups === 1 ? '' : 's'} de opções` : null,
                        p.allergens.length ? `Alergénios: ${p.allergens.join(', ')}` : null,
                        !p.showInMenu ? 'Escondido no menu QR' : null,
                        !p.showInPos ? 'Fora do POS' : null,
                      ].filter(Boolean).join(' · ');
                      return (
                        <tr key={p.id}>
                          <th scope="row" style={{ fontWeight: 400 }}>
                            <div className="prod-name">
                              <span className="thumb">
                                {p.imageUrl ? <img src={p.imageUrl} alt="" /> : <Icon name={categoryIcon(catName.get(p.categoryId) ?? '')} size={24} stroke={1.6} />}
                              </span>
                              <span style={{ minWidth: 0 }}>
                                <strong>{p.name}</strong>
                                {sub && <small>{sub}</small>}
                              </span>
                            </div>
                          </th>
                          <td className="muted">{catName.get(p.categoryId)}</td>
                          <td className="r num">{p.price > 0 ? <strong>{kz(p.price)}</strong> : <Link href={`/produtos/${p.id}`} className="price-missing" title="Indicar o preço">Sem preço</Link>}</td>
                          <td>
                            <div className="mbadges">
                              {mediaBadges(p).map((m) => (
                                <span key={m.label} className="mbadge" data-missing={!m.has} title={m.has ? `Tem ${m.title}` : `Ainda sem ${m.title}`}>
                                  <Icon name={m.has ? m.icon : 'minus'} size={13} stroke={2.2} />
                                  {m.has ? m.label : `Sem ${m.label === '3D' ? '3D' : m.label.toLowerCase()}`}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td>
                            <button type="button" role="switch" aria-checked={p.available} aria-label={`${p.name} à venda`} className="switch" onClick={() => void toggle(p)}>
                              <span className="switch__track" />
                              {p.available ? 'À venda' : p.price === 0 ? 'Por preço' : 'Esgotado'}
                            </button>
                          </td>
                          <td className="r">
                            <Link href={`/produtos/${p.id}`} className="btn btn--sm" aria-label={`Editar ${p.name}`}>Editar</Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              {products && shown.length === 0 && <p className="muted" style={{ margin: 0, padding: 32, textAlign: 'center' }}>Nenhum produto corresponde a estes filtros.</p>}
            </div>
            <div className="foot-notes">
              <span>{with3d} de {total} produtos já têm modelo 3D para ver na mesa (AR).</span>
              <span>Desligar &quot;À venda&quot; mostra o produto como esgotado no menu QR e bloqueia-o no POS.</span>
            </div>
          </section>
        </div>
      </div>
      <Toast message={toast} />
    </Shell>
  );
}
