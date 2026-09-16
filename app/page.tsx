"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Session } from "@supabase/supabase-js";
import Image from "next/image";
import { supabase } from "@/lib/supabase";

type Producto = {
  id: number;
  nombre: string;
  unidad: string;
  stock_actual: number;
  stock_minimo: number;
  activo: boolean;
};

type Movimiento = {
  id: number;
  created_at: string;
  producto_id: number;
  tipo: string;
  cantidad: number;
  precio_total: number | null;
  lugar: string | null;
  nota: string | null;
};

type Vista =
  | "inicio"
  | "productos"
  | "movimientos"
  | "ajuste"
  | "historial";

export default function Home() {
  const [session, setSession] = useState<Session | null>(null);
  const [vista, setVista] = useState<Vista>("inicio");

  // LOGIN
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mensaje, setMensaje] = useState("");

  // PRODUCTOS
  const [productos, setProductos] = useState<Producto[]>([]);
  const [nombre, setNombre] = useState("");
  const [unidad, setUnidad] = useState("");
  const [stockActual, setStockActual] = useState("");
  const [stockMinimo, setStockMinimo] = useState("");

  // Evita registrar el mismo producto dos veces al mismo tiempo
  const agregandoProductoRef = useRef(false);
  const [agregandoProducto, setAgregandoProducto] = useState(false);

  // MOVIMIENTOS
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [productoMovimiento, setProductoMovimiento] = useState("");
  const [tipoMovimiento, setTipoMovimiento] = useState("compra");
  const [cantidadMovimiento, setCantidadMovimiento] = useState("");
  const [precioTotal, setPrecioTotal] = useState("");
  const [lugar, setLugar] = useState("");
  const [notaMovimiento, setNotaMovimiento] = useState("");

  // AJUSTE
  const [productoAjuste, setProductoAjuste] = useState("");
  const [nuevoStock, setNuevoStock] = useState("");
  const [notaAjuste, setNotaAjuste] = useState("");

  const cargarProductos = async () => {
    const { data, error } = await supabase
      .from("productos")
      .select("*")
      .eq("activo", true)
      .order("nombre");

    if (error) {
      setMensaje("❌ " + error.message);
      return;
    }

    setProductos(data ?? []);
  };

  const cargarMovimientos = async () => {
    const { data, error } = await supabase
      .from("movimientos")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) {
      setMensaje("❌ " + error.message);
      return;
    }

    setMovimientos(data ?? []);
  };

  useEffect(() => {
    const revisarSesion = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      setSession(session);

      if (session) {
        await cargarProductos();
        await cargarMovimientos();
      }
    };

    revisarSesion();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);

      if (session) {
        cargarProductos();
        cargarMovimientos();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const iniciarSesion = async (e: FormEvent) => {
    e.preventDefault();

    setMensaje("Iniciando sesión...");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setMensaje("❌ " + error.message);
      return;
    }

    setMensaje("");
  };

  const cerrarSesion = async () => {
    await supabase.auth.signOut();

    setProductos([]);
    setMovimientos([]);
    setMensaje("");
    setVista("inicio");
  };

  const agregarProducto = async (e: FormEvent) => {
    e.preventDefault();

    // Evita que la función se ejecute dos veces al mismo tiempo
    if (agregandoProductoRef.current) {
      return;
    }

    agregandoProductoRef.current = true;
    setAgregandoProducto(true);

    try {
      const stockInicial = Number(stockActual);

      if (stockInicial < 0) {
        setMensaje("❌ El stock inicial no puede ser negativo");
        return;
      }

      // Creamos primero el producto con stock 0.
      // El stock real se registrará mediante un movimiento.
      const { data: productoCreado, error: errorProducto } =
        await supabase
          .from("productos")
          .insert({
            nombre,
            unidad,
            stock_actual: 0,
            stock_minimo: Number(stockMinimo),
          })
          .select("id")
          .single();

      if (errorProducto) {
        setMensaje("❌ " + errorProducto.message);
        return;
      }

      // Si comienza con stock, registramos su origen en el historial.
      if (stockInicial > 0) {
        const { error: errorMovimiento } = await supabase
          .from("movimientos")
          .insert({
            producto_id: productoCreado.id,
            tipo: "ajuste",
            cantidad: stockInicial,
            precio_total: null,
            lugar: null,
            nota: "Stock inicial",
          });

        if (errorMovimiento) {
          // Si falla el movimiento, eliminamos el producto recién creado
          // para no dejar datos inconsistentes.
          await supabase
            .from("productos")
            .delete()
            .eq("id", productoCreado.id);

          setMensaje("❌ No se pudo registrar el stock inicial");
          return;
        }
      }

      setNombre("");
      setUnidad("");
      setStockActual("");
      setStockMinimo("");

      setMensaje("✅ Producto agregado correctamente");

      await cargarProductos();
      await cargarMovimientos();
    } finally {
      agregandoProductoRef.current = false;
      setAgregandoProducto(false);
    }
  };

  const registrarMovimiento = async (e: FormEvent) => {
    e.preventDefault();

    if (!productoMovimiento) {
      setMensaje("❌ Debes seleccionar un producto");
      return;
    }

    const cantidad = Number(cantidadMovimiento);

    if (cantidad <= 0) {
      setMensaje("❌ La cantidad debe ser mayor a 0");
      return;
    }

    const cantidadFinal =
      tipoMovimiento === "compra" ? cantidad : -cantidad;

    const { error } = await supabase.from("movimientos").insert({
      producto_id: Number(productoMovimiento),
      tipo: tipoMovimiento,
      cantidad: cantidadFinal,
      precio_total: precioTotal ? Number(precioTotal) : null,
      lugar: lugar.trim() || null,
      nota: notaMovimiento.trim() || null,
    });

    if (error) {
      setMensaje("❌ " + error.message);
      return;
    }

    setProductoMovimiento("");
    setTipoMovimiento("compra");
    setCantidadMovimiento("");
    setPrecioTotal("");
    setLugar("");
    setNotaMovimiento("");

    setMensaje("✅ Movimiento registrado correctamente");

    await cargarProductos();
    await cargarMovimientos();
  };

  const ajustarInventario = async (e: FormEvent) => {
    e.preventDefault();

    const producto = productos.find(
      (producto) => producto.id === Number(productoAjuste)
    );

    if (!producto) {
      setMensaje("❌ Debes seleccionar un producto");
      return;
    }

    const stockReal = Number(nuevoStock);
    const stockActualProducto = Number(producto.stock_actual);

    if (stockReal < 0) {
      setMensaje("❌ El stock real no puede ser negativo");
      return;
    }

    const diferencia = stockReal - stockActualProducto;

    if (diferencia === 0) {
      setMensaje("ℹ️ El stock ya coincide con la cantidad indicada");
      return;
    }

    const { error } = await supabase.from("movimientos").insert({
      producto_id: producto.id,
      tipo: "ajuste",
      cantidad: diferencia,
      precio_total: null,
      lugar: null,
      nota: notaAjuste.trim() || "Ajuste de inventario",
    });

    if (error) {
      setMensaje("❌ " + error.message);
      return;
    }

    setProductoAjuste("");
    setNuevoStock("");
    setNotaAjuste("");

    setMensaje(
      `✅ ${producto.nombre} actualizado a ${stockReal} ${producto.unidad}`
    );

    await cargarProductos();
    await cargarMovimientos();
  };

  const productosBajos = productos.filter(
    (producto) =>
      Number(producto.stock_actual) <= Number(producto.stock_minimo)
  );

  const nombresTipos: Record<string, string> = {
    compra: "Compra",
    uso_pasteleria: "Uso pastelería",
    uso_casa: "Uso casa",
    merma: "Merma",
    ajuste: "Ajuste",
  };

  // LOGIN
  if (!session) {
    return (
      <main style={loginFondo}>
        <section style={loginCaja}>
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              marginBottom: "18px",
            }}
          >
            <Image
              src="/logo-maryte-real.jpg"
              alt="Logo El Rinconcito de la Maryte"
              width={170}
              height={170}
              priority
              style={{
                borderRadius: "50%",
                objectFit: "cover",
                boxShadow: "0 6px 20px rgba(0,0,0,0.12)",
              }}
            />
          </div>

          <h1
            style={{
              textAlign: "center",
              marginBottom: "5px",
            }}
          >
            Pastelería Maryte
          </h1>

          <p style={textoSecundario}>Sistema de inventario</p>

          <form onSubmit={iniciarSesion}>
            <label style={labelStyle}>Correo</label>

            <input
              style={inputStyle}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <label style={labelStyle}>Contraseña</label>

            <input
              style={inputStyle}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <button style={botonPrincipal} type="submit">
              Iniciar sesión
            </button>
          </form>

          {mensaje && <p style={mensajeStyle}>{mensaje}</p>}
        </section>
      </main>
    );
  }

  return (
    <main style={fondoApp}>
      <section style={contenedor}>
        {/* HEADER */}

        <header style={headerStyle}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "15px",
            }}
          >
            <Image
              src="/logo-maryte-real.jpg"
              alt="Logo El Rinconcito de la Maryte"
              width={68}
              height={68}
              style={{
                borderRadius: "50%",
                objectFit: "cover",
                boxShadow: "0 3px 12px rgba(0,0,0,0.10)",
              }}
            />

            <div>
              <h1 style={{ margin: 0 }}>Pastelería Maryte</h1>

              <p
                style={{
                  margin: "5px 0 0",
                  color: "#777",
                }}
              >
                Sistema de inventario
              </p>
            </div>
          </div>

          <button style={botonSecundario} onClick={cerrarSesion}>
            Cerrar sesión
          </button>
        </header>

        {/* MENÚ */}

        <nav style={menuStyle}>
          <BotonMenu
            texto="🏠 Inicio"
            activo={vista === "inicio"}
            onClick={() => setVista("inicio")}
          />

          <BotonMenu
            texto="📦 Inventario"
            activo={vista === "productos"}
            onClick={() => setVista("productos")}
          />

          <BotonMenu
            texto="🔄 Movimiento"
            activo={vista === "movimientos"}
            onClick={() => setVista("movimientos")}
          />

          <BotonMenu
            texto="✏️ Ajustar"
            activo={vista === "ajuste"}
            onClick={() => setVista("ajuste")}
          />

          <BotonMenu
            texto="📋 Historial"
            activo={vista === "historial"}
            onClick={() => setVista("historial")}
          />
        </nav>

        {mensaje && <div style={mensajeCaja}>{mensaje}</div>}

        {/* INICIO */}

        {vista === "inicio" && (
          <>
            <h2>Resumen</h2>

            <div style={tarjetas}>
              <Tarjeta
                titulo="Productos registrados"
                valor={productos.length}
                icono="📦"
              />

              <Tarjeta
                titulo="Stock bajo"
                valor={productosBajos.length}
                icono="⚠️"
              />

              <Tarjeta
                titulo="Movimientos recientes"
                valor={movimientos.length}
                icono="🔄"
              />
            </div>

            {productosBajos.length > 0 && (
              <section style={alertaCaja}>
                <h3 style={{ marginTop: 0 }}>
                  ⚠️ Productos con stock bajo
                </h3>

                {productosBajos.map((producto) => (
                  <p key={producto.id}>
                    <strong>{producto.nombre}</strong>:{" "}
                    {producto.stock_actual} {producto.unidad}
                  </p>
                ))}
              </section>
            )}

            <h2 style={tituloTabla}>Inventario actual</h2>

            <TablaInventario productos={productos} />
          </>
        )}

        {/* PRODUCTOS */}

        {vista === "productos" && (
          <>
            <div style={tituloSeccion}>
              <div>
                <h2 style={{ marginBottom: "5px" }}>📦 Inventario</h2>

                <p style={{ color: "#777", marginTop: 0 }}>
                  Registra y revisa los insumos disponibles.
                </p>
              </div>
            </div>

            <section style={panel}>
              <h3>Agregar producto</h3>

              <form onSubmit={agregarProducto}>
                <div style={gridFormulario}>
                  <Campo
                    label="Nombre"
                    value={nombre}
                    onChange={setNombre}
                    placeholder="Ej: Huevos"
                  />

                  <Campo
                    label="Unidad"
                    value={unidad}
                    onChange={setUnidad}
                    placeholder="Unidades, kg, litros..."
                  />

                  <Campo
                    label="Stock actual"
                    value={stockActual}
                    onChange={setStockActual}
                    type="number"
                  />

                  <Campo
                    label="Stock mínimo"
                    value={stockMinimo}
                    onChange={setStockMinimo}
                    type="number"
                  />
                </div>

                <button
                  style={{
                    ...botonPrincipal,
                    opacity: agregandoProducto ? 0.6 : 1,
                    cursor: agregandoProducto
                      ? "not-allowed"
                      : "pointer",
                  }}
                  type="submit"
                  disabled={agregandoProducto}
                >
                  {agregandoProducto
                    ? "Agregando..."
                    : "+ Agregar producto"}
                </button>
              </form>
            </section>

            <h3 style={tituloTabla}>Productos registrados</h3>

            <TablaInventario productos={productos} />
          </>
        )}

        {/* MOVIMIENTOS */}

        {vista === "movimientos" && (
          <>
            <div style={encabezadoContenido}>
              <h2>🔄 Registrar movimiento</h2>

              <p style={{ color: "#777" }}>
                Registra compras, uso en pastelería, uso de casa o pérdidas.
              </p>
            </div>

            <section style={panel}>
              <form onSubmit={registrarMovimiento}>
                <label style={labelStyle}>Producto</label>

                <select
                  style={inputStyle}
                  value={productoMovimiento}
                  onChange={(e) =>
                    setProductoMovimiento(e.target.value)
                  }
                  required
                >
                  <option value="">Seleccionar producto</option>

                  {productos.map((producto) => (
                    <option key={producto.id} value={producto.id}>
                      {producto.nombre}
                    </option>
                  ))}
                </select>

                <label style={labelStyle}>Tipo de movimiento</label>

                <select
                  style={inputStyle}
                  value={tipoMovimiento}
                  onChange={(e) =>
                    setTipoMovimiento(e.target.value)
                  }
                >
                  <option value="compra">Compra</option>

                  <option value="uso_pasteleria">
                    Uso pastelería
                  </option>

                  <option value="uso_casa">Uso casa</option>

                  <option value="merma">Merma / pérdida</option>
                </select>

                <Campo
                  label="Cantidad"
                  value={cantidadMovimiento}
                  onChange={setCantidadMovimiento}
                  type="number"
                />

                {tipoMovimiento === "compra" && (
                  <>
                    <Campo
                      label="Precio total (opcional)"
                      value={precioTotal}
                      onChange={setPrecioTotal}
                      type="number"
                    />

                    <Campo
                      label="Lugar de compra (opcional)"
                      value={lugar}
                      onChange={setLugar}
                      placeholder="Mayorista, supermercado..."
                    />
                  </>
                )}

                <Campo
                  label="Nota (opcional)"
                  value={notaMovimiento}
                  onChange={setNotaMovimiento}
                  placeholder="Ej: compra semanal"
                />

                <button style={botonPrincipal} type="submit">
                  Guardar movimiento
                </button>
              </form>
            </section>
          </>
        )}

        {/* AJUSTE */}

        {vista === "ajuste" && (
          <>
            <div style={encabezadoContenido}>
              <h2>✏️ Ajustar inventario</h2>

              <p style={{ color: "#777" }}>
                Úsalo cuando la cantidad física no coincida con la del sistema.
              </p>
            </div>

            <section style={panel}>
              <form onSubmit={ajustarInventario}>
                <label style={labelStyle}>Producto</label>

                <select
                  style={inputStyle}
                  value={productoAjuste}
                  onChange={(e) =>
                    setProductoAjuste(e.target.value)
                  }
                  required
                >
                  <option value="">Seleccionar producto</option>

                  {productos.map((producto) => (
                    <option key={producto.id} value={producto.id}>
                      {producto.nombre} — actual:{" "}
                      {producto.stock_actual} {producto.unidad}
                    </option>
                  ))}
                </select>

                <Campo
                  label="Cantidad real"
                  value={nuevoStock}
                  onChange={setNuevoStock}
                  type="number"
                  placeholder="Cantidad que realmente tienes"
                />

                <Campo
                  label="Motivo / nota"
                  value={notaAjuste}
                  onChange={setNotaAjuste}
                  placeholder="Ej: conteo físico"
                />

                <button style={botonPrincipal} type="submit">
                  Ajustar inventario
                </button>
              </form>
            </section>
          </>
        )}

        {/* HISTORIAL */}

        {vista === "historial" && (
          <>
            <div style={encabezadoContenido}>
              <h2>📋 Historial de movimientos</h2>

              <p style={{ color: "#777" }}>
                Últimos movimientos registrados en el inventario.
              </p>
            </div>

            <div style={contenedorTabla}>
              <table style={tablaStyle}>
                <thead>
                  <tr>
                    <th style={thStyle}>Fecha</th>
                    <th style={thStyle}>Producto</th>
                    <th style={thStyle}>Movimiento</th>
                    <th style={thStyle}>Cantidad</th>
                    <th style={thStyle}>Precio</th>
                    <th style={thStyle}>Lugar</th>
                    <th style={thStyle}>Nota</th>
                  </tr>
                </thead>

                <tbody>
                  {movimientos.map((movimiento) => {
                    const producto = productos.find(
                      (producto) =>
                        producto.id === movimiento.producto_id
                    );

                    return (
                      <tr key={movimiento.id}>
                        <td style={tdStyle}>
                          {new Date(
                            movimiento.created_at
                          ).toLocaleString("es-CL")}
                        </td>

                        <td style={tdStyle}>
                          {producto?.nombre ?? "Producto"}
                        </td>

                        <td style={tdStyle}>
                          {nombresTipos[movimiento.tipo] ??
                            movimiento.tipo}
                        </td>

                        <td style={tdStyle}>
                          {Number(movimiento.cantidad) > 0 ? "+" : ""}
                          {movimiento.cantidad}
                        </td>

                        <td style={tdStyle}>
                          {movimiento.precio_total !== null
                            ? `$${Number(
                                movimiento.precio_total
                              ).toLocaleString("es-CL")}`
                            : "-"}
                        </td>

                        <td style={tdStyle}>
                          {movimiento.lugar ?? "-"}
                        </td>

                        <td style={tdStyle}>
                          {movimiento.nota ?? "-"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

function BotonMenu({
  texto,
  activo,
  onClick,
}: {
  texto: string;
  activo: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        border: "none",
        padding: "12px 18px",
        borderRadius: "10px",
        cursor: "pointer",
        fontWeight: 600,
        background: activo ? "#d86c8d" : "#ffffff",
        color: activo ? "#ffffff" : "#555",
        boxShadow: activo
          ? "0 4px 10px rgba(216,108,141,0.25)"
          : "0 1px 4px rgba(0,0,0,0.08)",
      }}
    >
      {texto}
    </button>
  );
}

function Tarjeta({
  titulo,
  valor,
  icono,
}: {
  titulo: string;
  valor: number;
  icono: string;
}) {
  return (
    <div style={tarjetaStyle}>
      <div style={{ fontSize: "32px" }}>{icono}</div>

      <div>
        <p style={{ margin: 0, color: "#777" }}>{titulo}</p>

        <strong style={{ fontSize: "28px" }}>{valor}</strong>
      </div>
    </div>
  );
}

function Campo({
  label,
  value,
  onChange,
  type = "text",
  placeholder = "",
}: {
  label: string;
  value: string;
  onChange: (valor: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>

      <input
        style={inputStyle}
        type={type}
        step={type === "number" ? "0.01" : undefined}
        min={type === "number" ? "0" : undefined}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        required={!label.includes("opcional")}
      />
    </div>
  );
}

function TablaInventario({
  productos,
}: {
  productos: Producto[];
}) {
  if (productos.length === 0) {
    return (
      <p style={{ textAlign: "center" }}>
        No hay productos registrados todavía.
      </p>
    );
  }

  return (
    <div style={contenedorTabla}>
      <table style={tablaStyle}>
        <thead>
          <tr>
            <th style={thStyle}>Producto</th>
            <th style={thStyle}>Stock</th>
            <th style={thStyle}>Unidad</th>
            <th style={thStyle}>Estado</th>
          </tr>
        </thead>

        <tbody>
          {productos.map((producto) => {
            const stockBajo =
              Number(producto.stock_actual) <=
              Number(producto.stock_minimo);

            return (
              <tr key={producto.id}>
                <td style={tdStyle}>
                  <strong>{producto.nombre}</strong>
                </td>

                <td style={tdStyle}>{producto.stock_actual}</td>

                <td style={tdStyle}>{producto.unidad}</td>

                <td style={tdStyle}>
                  {stockBajo ? (
                    <span style={badgeBajo}>
                      ⚠️ Stock bajo
                    </span>
                  ) : (
                    <span style={badgeNormal}>
                      ● Normal
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ESTILOS */

const fondoApp: CSSProperties = {
  minHeight: "100vh",
  background: "#f8f4f3",
  padding: "30px 20px",
  fontFamily: "Arial, sans-serif",
  color: "#332a2a",
};

const contenedor: CSSProperties = {
  maxWidth: "1100px",
  margin: "0 auto",
  background: "#fff",
  borderRadius: "18px",
  padding: "30px",
  boxShadow: "0 8px 30px rgba(0,0,0,0.06)",
};

const headerStyle: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: "20px",
  marginBottom: "25px",
};

const menuStyle: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  justifyContent: "center",
  gap: "10px",
  marginBottom: "30px",
  paddingBottom: "20px",
  borderBottom: "1px solid #eee",
};

const tarjetas: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
  gap: "15px",
};

const tarjetaStyle: CSSProperties = {
  border: "1px solid #eee",
  borderRadius: "14px",
  padding: "20px",
  display: "flex",
  alignItems: "center",
  gap: "15px",
  background: "#fff",
  boxShadow: "0 2px 10px rgba(0,0,0,0.04)",
};

const panel: CSSProperties = {
  width: "100%",
  maxWidth: "650px",
  margin: "0 auto",
  padding: "25px",
  border: "1px solid #eee",
  borderRadius: "14px",
  background: "#fffafa",
  boxSizing: "border-box",
};

const gridFormulario: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
  gap: "15px",
  marginBottom: "20px",
};

const labelStyle: CSSProperties = {
  display: "block",
  marginTop: "14px",
  marginBottom: "6px",
  fontWeight: 600,
};

const inputStyle: CSSProperties = {
  width: "100%",
  padding: "11px 12px",
  border: "1px solid #d8d2d2",
  borderRadius: "8px",
  fontSize: "15px",
  boxSizing: "border-box",
  background: "#fff",
  color: "#222",
};

const botonPrincipal: CSSProperties = {
  marginTop: "18px",
  width: "100%",
  padding: "12px",
  border: "none",
  borderRadius: "9px",
  background: "#d86c8d",
  color: "#fff",
  fontSize: "15px",
  fontWeight: 700,
  cursor: "pointer",
};

const botonSecundario: CSSProperties = {
  padding: "10px 14px",
  border: "1px solid #ddd",
  borderRadius: "9px",
  background: "#fff",
  cursor: "pointer",
};

const contenedorTabla: CSSProperties = {
  width: "100%",
  maxWidth: "900px",
  margin: "0 auto",
  overflowX: "auto",
};

const tablaStyle: CSSProperties = {
  width: "100%",
  maxWidth: "900px",
  margin: "0 auto",
  borderCollapse: "collapse",
  background: "#fff",
};

const thStyle: CSSProperties = {
  textAlign: "left",
  padding: "12px",
  background: "#f6eeee",
  borderBottom: "1px solid #ddd",
  whiteSpace: "nowrap",
};

const tdStyle: CSSProperties = {
  padding: "12px",
  borderBottom: "1px solid #eee",
};

const badgeNormal: CSSProperties = {
  padding: "5px 9px",
  borderRadius: "20px",
  background: "#e7f6ec",
  color: "#207a3c",
  fontSize: "13px",
  fontWeight: 600,
};

const badgeBajo: CSSProperties = {
  padding: "5px 9px",
  borderRadius: "20px",
  background: "#fff0f0",
  color: "#b02a37",
  fontSize: "13px",
  fontWeight: 600,
};

const mensajeCaja: CSSProperties = {
  width: "100%",
  maxWidth: "900px",
  margin: "0 auto 20px",
  padding: "12px 15px",
  background: "#f7f3f3",
  borderRadius: "8px",
  boxSizing: "border-box",
};

const alertaCaja: CSSProperties = {
  width: "100%",
  maxWidth: "900px",
  margin: "20px auto 0",
  padding: "20px",
  background: "#fff5e6",
  borderRadius: "12px",
  border: "1px solid #f3d8a5",
  boxSizing: "border-box",
};

const tituloSeccion: CSSProperties = {
  maxWidth: "900px",
  margin: "0 auto",
};

const tituloTabla: CSSProperties = {
  width: "100%",
  maxWidth: "900px",
  margin: "30px auto 10px",
};

const encabezadoContenido: CSSProperties = {
  width: "100%",
  maxWidth: "650px",
  margin: "0 auto",
};

const loginFondo: CSSProperties = {
  minHeight: "100vh",
  background: "#f8f4f3",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "20px",
  fontFamily: "Arial, sans-serif",
};

const loginCaja: CSSProperties = {
  width: "100%",
  maxWidth: "400px",
  padding: "35px",
  background: "#fff",
  borderRadius: "18px",
  boxShadow: "0 10px 35px rgba(0,0,0,0.08)",
};

const textoSecundario: CSSProperties = {
  textAlign: "center",
  color: "#777",
  marginTop: 0,
  marginBottom: "25px",
};

const mensajeStyle: CSSProperties = {
  marginTop: "20px",
  textAlign: "center",
};