import type { CodeLanguage } from '../types/qa';

export interface CodePreset {
  id: string;
  title: string;
  subtitle: string;
  filename: string;
  language: CodeLanguage;
  code: string;
  testCode: string;
}

export const CODE_PRESETS: CodePreset[] = [
  {
    id: 'checkout-bugs',
    title: 'Carrito e impuestos',
    subtitle: 'Errores de cálculo y bordes nulos',
    filename: 'checkout.ts',
    language: 'typescript',
    code: `export interface CartItem {
  sku: string;
  price: number;
  qty: number;
}

export function calculateOrderTotal(
  items: CartItem[],
  discountPercent: number = 0,
  taxRate: number = 0.16
): { subtotal: number; discount: number; tax: number; total: number; averageUnit: number } {
  let subtotal = 0;
  for (let i = 0; i <= items.length; i++) {
    const item = items[i];
    subtotal += item.price * item.qty;
  }

  const discount = subtotal * (discountPercent / 100);
  const taxable = subtotal - discount;
  const tax = taxable * taxRate;
  const total = taxable + tax;
  const averageUnit = total / items.length;

  return { subtotal, discount, tax, total, averageUnit };
}

export function applyCoupon(total: number, code: string): number {
  if (code == 'VIP20') {
    return total - total * 0.2;
  }
  return total;
}
`,
    testCode: `describe('calculateOrderTotal', () => {
  it('calcula subtotal, descuento e impuesto correctamente', () => {
    const res = calculateOrderTotal(
      [
        { sku: 'A1', price: 100, qty: 2 },
        { sku: 'B2', price: 50, qty: 1 },
      ],
      10,
      0.16
    );
    expect(res.subtotal).toBe(250);
    expect(res.discount).toBe(25);
    expect(res.tax).toBeCloseTo(36, 2);
    expect(res.total).toBeCloseTo(261, 2);
  });

  it('maneja un carrito vacío sin lanzar excepción ni NaN', () => {
    const res = calculateOrderTotal([], 0, 0.16);
    expect(res.total).toBe(0);
    expect(res.averageUnit).toBe(0);
  });

  it('rechaza descuentos inválidos menores a 0 o mayores a 100', () => {
    expect(() =>
      calculateOrderTotal([{ sku: 'A1', price: 100, qty: 1 }], 150, 0.16)
    ).toThrow();
  });

  it('aplica cupón VIP20 con igualdad estricta', () => {
    expect(applyCoupon(100, 'VIP20')).toBe(80);
    expect(applyCoupon(100, 'OTRO')).toBe(100);
  });
});
`,
  },
  {
    id: 'auth-vuln',
    title: 'Sesión y consultas',
    subtitle: 'Inyección SQL, secreto y catch vacío',
    filename: 'auth-session.ts',
    language: 'typescript',
    code: `const JWT_SECRET = "prod_secret_key_991823_hardcoded";

export interface UserRecord {
  id: string;
  email: string;
  role: string;
}

export function buildUserQuery(userInputEmail: string): string {
  return \`SELECT id, email, role FROM users WHERE email = '\${userInputEmail}'\`;
}

export function parseSessionPayload(rawJson: string): UserRecord | null {
  try {
    const parsed = JSON.parse(rawJson);
    if (parsed.id == null) return null;
    return parsed as UserRecord;
  } catch (err) {
  }
  return null;
}

export function renderWelcomeBanner(username: string): string {
  const container = { innerHTML: '' };
  container.innerHTML = \`<span>Hola, \${username}</span>\`;
  return container.innerHTML;
}

export function verifyAdminToken(token: string): boolean {
  return token == JWT_SECRET;
}
`,
    testCode: `describe('Seguridad en auth-session', () => {
  it('no debe interpolar SQL directamente desde entrada de usuario', () => {
    const query = buildUserQuery("admin@test.com' OR '1'='1");
    expect(query).not.toContain("' OR '1'='1");
  });

  it('parseSessionPayload retorna null ante JSON corrupto', () => {
    expect(parseSessionPayload('{invalid')).toBeNull();
  });

  it('escapa etiquetas HTML en el banner de bienvenida', () => {
    const html = renderWelcomeBanner('<script>alert(1)</script>');
    expect(html).not.toContain('<script>');
  });
});
`,
  },
  {
    id: 'async-race',
    title: 'Cola asíncrona',
    subtitle: 'forEach(async) y condición de carrera',
    filename: 'async-queue.ts',
    language: 'typescript',
    code: `export async function processBatch(
  ids: string[],
  worker: (id: string) => Promise<number>
): Promise<{ processed: number[]; failed: string[] }> {
  const processed: number[] = [];
  const failed: string[] = [];

  ids.forEach(async (id) => {
    try {
      const value = await worker(id);
      processed.push(value);
    } catch {
      failed.push(id);
    }
  });

  return { processed, failed };
}

export function dedupePreservingOrder(items: string[]): string[] {
  const seen: string[] = [];
  for (var i = 0; i < items.length; i++) {
    if (!seen.includes(items[i])) {
      seen.push(items[i]);
    }
  }
  return seen;
}
`,
    testCode: `describe('processBatch', () => {
  it('espera a que todas las tareas asíncronas concluyan antes de retornar', async () => {
    const res = await processBatch(['a', 'b', 'c'], async (id) => {
      await new Promise((r) => setTimeout(r, 15));
      if (id === 'b') throw new Error('fallo simulado');
      return id.charCodeAt(0);
    });

    expect(res.processed).toEqual([97, 99]);
    expect(res.failed).toEqual(['b']);
  });

  it('dedupePreservingOrder elimina duplicados manteniendo el orden', () => {
    expect(dedupePreservingOrder(['x', 'y', 'x', 'z'])).toEqual(['x', 'y', 'z']);
  });
});
`,
  },
  {
    id: 'clean-reference',
    title: 'Limitador limpio',
    subtitle: 'Módulo de referencia sin errores',
    filename: 'rate-limiter.ts',
    language: 'typescript',
    code: `export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
}

export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests: number, windowMs: number) {
    if (!Number.isInteger(maxRequests) || maxRequests <= 0) {
      throw new RangeError('maxRequests debe ser un entero positivo');
    }
    if (!Number.isFinite(windowMs) || windowMs <= 0) {
      throw new RangeError('windowMs debe ser mayor a 0');
    }
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  check(clientKey: string, nowMs: number = Date.now()): RateLimitDecision {
    if (!clientKey || typeof clientKey !== 'string') {
      throw new TypeError('clientKey debe ser una cadena no vacía');
    }

    const cutoff = nowMs - this.windowMs;
    const recent = (this.hits.get(clientKey) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      this.hits.set(clientKey, recent);
      return {
        allowed: false,
        remaining: 0,
        resetAtMs: recent[0] + this.windowMs,
      };
    }

    const updated = [...recent, nowMs];
    this.hits.set(clientKey, updated);
    return {
      allowed: true,
      remaining: this.maxRequests - updated.length,
      resetAtMs: updated[0] + this.windowMs,
    };
  }
}
`,
    testCode: `describe('SlidingWindowLimiter', () => {
  it('permite peticiones dentro del límite y bloquea el exceso', () => {
    const limiter = new SlidingWindowLimiter(2, 1000);
    const first = limiter.check('ip-1', 100);
    const second = limiter.check('ip-1', 200);
    const third = limiter.check('ip-1', 300);

    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);
    expect(third.allowed).toBe(false);
    expect(third.resetAtMs).toBe(1100);
  });

  it('libera la cuota cuando avanza la ventana temporal', () => {
    const limiter = new SlidingWindowLimiter(1, 500);
    expect(limiter.check('user-9', 1000).allowed).toBe(true);
    expect(limiter.check('user-9', 1200).allowed).toBe(false);
    expect(limiter.check('user-9', 1600).allowed).toBe(true);
  });

  it('valida parámetros inválidos en constructor y check', () => {
    expect(() => new SlidingWindowLimiter(0, 1000)).toThrow(RangeError);
    const limiter = new SlidingWindowLimiter(3, 1000);
    expect(() => limiter.check('')).toThrow(TypeError);
  });
});
`,
  },
];
