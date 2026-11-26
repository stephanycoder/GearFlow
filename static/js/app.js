// GEARFLOW 2.0 - SISTEMA DE VENDAS

const $ = s => document.querySelector(s);

const esc = v => String(v ?? '').replace(
    /[&<>"']/g,
    c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c])
);

const money = v => (Number(v || 0) / 100).toLocaleString(
    'pt-BR',
    {
        style: 'currency',
        currency: 'BRL'
    }
);

const admin = ROLE === 'admin';
const client = ROLE === 'cliente';

let products = [];
let sales = [];
let users = [];
let coupons = [];
let cart = {};
let page = '';
let appliedCoupon = null;
let lastOrder = null;
let navigation = 0;

document.body.classList.toggle('store-mode', client);


// MENUS

const menus = admin
    ? [
        'Dashboard',
        'Produtos',
        'Estoque',
        'Usuários',
        'Vendas',
        'Promoções',
        'Relatórios',
        'Perfil'
    ]
    : client
        ? [
            'Início',
            'Produtos',
            'Ofertas',
            'Carrinho',
            'Meus pedidos',
            'Perfil'
        ]
        : [
            'Dashboard',
            'Produtos',
            'Nova venda',
            'Histórico',
            'Perfil'
        ];

const icons = {

    'Dashboard': '<i data-lucide="layout-dashboard"></i>',

    'Início': '<i data-lucide="house"></i>',

    'Produtos': '<i data-lucide="package"></i>',

    'Estoque': '<i data-lucide="warehouse"></i>',

    'Usuários': '<i data-lucide="users"></i>',

    'Vendas': '<i data-lucide="shopping-bag"></i>',

    'Promoções': '<i data-lucide="tags"></i>',

    'Ofertas': '<i data-lucide="flame"></i>',

    'Relatórios': '<i data-lucide="chart-no-axes-combined"></i>',

    'Perfil': '<i data-lucide="circle-user-round"></i>',

    'Carrinho': '<i data-lucide="shopping-cart"></i>',

    'Nova venda': '<i data-lucide="shopping-basket"></i>',

    'Histórico': '<i data-lucide="history"></i>',

    'Meus pedidos': '<i data-lucide="clipboard-list"></i>'

};


// COMUNICAÇÃO COM O PYTHON

async function api(path, method = 'GET', body) {

    const response = await fetch('/api/' + path, {
        method,
        headers: {
            'Content-Type': 'application/json',
            'X-CSRF': CSRF
        },
        body: body === undefined
            ? undefined
            : JSON.stringify(body)
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw Error(result.error || 'Erro na operação.');
    }

    return result;
}


// NOTIFICAÇÕES

let toastTimer;

function toast(message) {

    const t = $('#toast');

    t.textContent = message;
    t.style.display = 'block';

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        t.style.display = 'none';
    }, 4000);
}


// UPLOAD DE IMAGENS

async function uploadImage(file) {

    if (!file || !file.size) return null;

    if (file.size > 5 * 1024 * 1024) {
        throw Error('A imagem deve ter até 5 MB.');
    }

    const formData = new FormData();

    formData.append('image', file);

    const response = await fetch('/api/upload', {
        method: 'POST',
        headers: {
            'X-CSRF': CSRF
        },
        body: formData
    });

    const result = await response.json();

    if (!response.ok) {
        throw Error(result.error || 'Erro ao enviar imagem.');
    }

    return result.image;
}


function imagePath(path) {

    return /^\/static\/images\/[a-f0-9]{32}\.(jpg|jpeg|png|webp)$/i
        .test(path || '')
        ? path
        : '';
}


function previewImage(input) {

    const file = input.files[0];

    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
        toast('A imagem deve ter até 5 MB.');
        input.value = '';
        return;
    }

    const reader = new FileReader();

    reader.onload = event => {

        const preview = $('#imagePreview');

        if (preview) {
            preview.src = event.target.result;
            preview.style.display = 'block';
        }
    };

    reader.readAsDataURL(file);
}


// COMPONENTES VISUAIS

function heading(title, description, action = '') {

    return `
        <div class="heading">
            <div>
                <h1>${title}</h1>
                <p>${description}</p>
            </div>
            ${action}
        </div>
    `;
}


function metric(label, value, icon) {

    return `
        <div class="card">
            <div class="symbol">${icon}</div>
            <small>${label}</small>
            <strong>${value}</strong>
        </div>
    `;
}


function table(headers, list) {

    return `
        <div class="panel table-wrap">
            <table>
                <thead>
                    <tr>
                        ${headers.map(h =>
                            `<th>${h}</th>`
                        ).join('')}
                    </tr>
                </thead>

                <tbody>
                    ${list.map(row => `
                        <tr>
                            ${row.map(c =>
                                `<td>${c}</td>`
                            ).join('')}
                        </tr>
                    `).join('') || `
                        <tr>
                            <td colspan="${headers.length}">
                                Nenhum registro encontrado.
                            </td>
                        </tr>
                    `}
                </tbody>
            </table>
        </div>
    `;
}


function field(label, name, value = '', type = 'text', extra = '') {

    return `
        <label>
            ${label}
            <input
                name="${name}"
                type="${type}"
                value="${esc(value)}"
                ${extra}
            >
        </label>
    `;
}


function textarea(label, name, value = '') {

    return `
        <label>
            ${label}
            <textarea name="${name}" rows="4">${esc(value)}</textarea>
        </label>
    `;
}


function select(label, name, options, value = '') {

    return `
        <label>
            ${label}
            <select name="${name}">
                ${options.map(o => `
                    <option
                        ${String(o) === String(value)
                            ? 'selected'
                            : ''}
                    >
                        ${esc(o)}
                    </option>
                `).join('')}
            </select>
        </label>
    `;
}


// JANELAS DE FORMULÁRIOS

function modal(title, fields, callback) {

    const f = $('#form');

    f.innerHTML = `
        <h2>${title}</h2>

        ${fields}

        <div class="actions">
            <button type="submit">
                Salvar
            </button>

            <button
                type="button"
                class="secondary"
                onclick="document.querySelector('#modal').close()"
            >
                Cancelar
            </button>
        </div>
    `;

    f.onsubmit = async event => {

        event.preventDefault();

        const button = f.querySelector('button[type="submit"]');

        button.disabled = true;

        try {

            await callback(
                Object.fromEntries(new FormData(f))
            );

            $('#modal').close();

            toast('Registro salvo com sucesso.');

            await go(page);

        } catch (error) {

            toast(error.message);

        } finally {

            button.disabled = false;
        }
    };

    $('#modal').showModal();
}


// PREÇOS E PROMOÇÕES

function priceOf(p) {

    return p.final_price ?? p.price;
}


function isOffer(p) {

    return priceOf(p) < p.price;
}


function priceHTML(p) {

    return `
        <div class="product-price">

            ${isOffer(p) ? `
                <small>
                    <s>${money(p.price)}</s>
                </small>

                <span class="discount-badge">
                    ${p.discount_percent || 0}% OFF
                </span>
            ` : ''}

            <strong>${money(priceOf(p))}</strong>

        </div>
    `;
}


// CADASTRAR E EDITAR PRODUTOS

function productForm(id) {

    const p = products.find(x => x.id === id) || {};

    const currentImage = imagePath(p.image);

    const photoField = `
        <label>
            Foto do produto

            <input
                type="file"
                name="photo"
                accept=".jpg,.jpeg,.png,.webp"
                onchange="previewImage(this)"
            >
        </label>

        <small>
            JPG, PNG ou WEBP. Máximo de 5 MB.
        </small>

        <img
            id="imagePreview"
            src="${esc(currentImage)}"
            alt="Foto do produto"
            style="
                display:${currentImage ? 'block' : 'none'};
                width:100%;
                height:180px;
                object-fit:contain;
                margin:15px 0;
            "
        >
    `;

    modal(

        id ? 'Editar produto' : 'Novo produto',

        field('Nome do produto', 'name', p.name, 'text', 'required')

        + field('Categoria', 'category', p.category, 'text', 'required')

        + field('Marca', 'brand', p.brand)

        + field('Modelo', 'model', p.model)

        + textarea('Descrição', 'description', p.description)

        + textarea(
            'Especificações técnicas',
            'specifications',
            p.specifications
        )

        + field('Garantia', 'warranty', p.warranty)

        + field(
            'Preço de custo (R$)',
            'cost',
            p.cost == null ? '' : p.cost / 100,
            'number',
            'min="0" step="0.01"'
        )

        + field(
            'Preço de venda (R$)',
            'price',
            p.price == null ? '' : p.price / 100,
            'number',
            'min="0" step="0.01" required'
        )

        + field(
            'Preço promocional (R$)',
            'promotional_price',
            p.promotional_price == null
                ? ''
                : p.promotional_price / 100,
            'number',
            'min="0" step="0.01"'
        )

        + '<small>Deixe o preço promocional vazio para não aplicar oferta.</small>'

        + (id ? '' : field(
            'Estoque inicial',
            'stock',
            0,
            'number',
            'min="0" required'
        ))

        + photoField,

        async d => {

            let image = currentImage;

            if (d.photo && d.photo.size > 0) {
                image = await uploadImage(d.photo);
            }

            delete d.photo;

            const price = Math.round(Number(d.price) * 100);

            const cost = d.cost === ''
                ? null
                : Math.round(Number(d.cost) * 100);

            const promotional = d.promotional_price === ''
                ? null
                : Math.round(Number(d.promotional_price) * 100);

            if (promotional !== null && promotional >= price) {
                throw Error(
                    'O preço promocional deve ser menor que o preço de venda.'
                );
            }

            await api(
                'products' + (id ? '/' + id : ''),
                id ? 'PUT' : 'POST',
                {
                    ...d,
                    image,
                    price,
                    cost,
                    promotional_price: promotional
                }
            );
        }
    );
}


// EXCLUIR PRODUTOS

async function removeProduct(id) {

    if (!confirm('Excluir produto do catálogo?')) return;

    try {

        await api('products/' + id, 'DELETE');

        await go(page);

    } catch (error) {

        toast(error.message);
    }
}


// CONTROLE DE ESTOQUE

function stockForm(id) {

    modal(

        'Movimentar estoque',

        select('Operação', 'op', ['Entrada', 'Saída'])

        + field(
            'Quantidade',
            'qty',
            1,
            'number',
            'min="1" required'
        )

        + field('Motivo', 'reason', '', 'text', 'required'),

        d => api('stock', 'POST', {
            id,
            delta: Number(d.qty) * (d.op === 'Entrada' ? 1 : -1),
            reason: d.reason
        })
    );
}


// GERENCIAMENTO DE USUÁRIOS

function userForm(id) {

    const u = users.find(x => x.id === id) || {};

    modal(

        id ? 'Editar usuário' : 'Novo usuário',

        field('Nome', 'name', u.name, 'text', 'required')

        + field('E-mail', 'email', u.email, 'email', 'required')

        + select(
            'Perfil',
            'role',
            ['admin', 'vendedor', 'cliente'],
            u.role
        )

        + (id
            ? select('Situação', 'active', ['1', '0'], u.active)
            : field(
                'Senha',
                'password',
                '',
                'password',
                'minlength="6" required'
            )
        ),

        d => api(
            'users' + (id ? '/' + id : ''),
            id ? 'PUT' : 'POST',
            d
        )
    );
}


// IMAGENS DOS PRODUTOS

function productImage(p, small = false) {

    const image = imagePath(p.image);

    if (image) {

        return `
            <img
                class="product-image"
                src="${esc(image)}"
                alt="${esc(p.name)}"
                loading="lazy"
                style="
                    width:${small ? '60px' : '100%'};
                    height:${small ? '60px' : '200px'};
                    object-fit:contain;
                    border-radius:10px;
                    background:#f8fafc;
                "
            >
        `;
    }

    return `
        <div class="product-art"
            style="${small
                ? 'width:60px;height:60px;font-size:25px;'
                : ''}"
        >
            ${p.category === 'Áudio' ? '♫' : '◈'}
        </div>
    `;
}


// TABELA ADMINISTRATIVA DE PRODUTOS

function productTable(list) {

    return table(

        [
            'Foto',
            'Produto',
            'Categoria',
            'Preço',
            ...(admin ? ['Custo'] : []),
            'Estoque',
            'Situação',
            ...(admin ? ['Ações'] : [])
        ],

        list.map(p => [

            productImage(p, true),

            `<strong>${esc(p.name)}</strong>
             <small>${esc(p.brand || '')}</small>`,

            esc(p.category),

            priceHTML(p),

            ...(admin ? [
                p.cost == null
                    ? 'Não informado'
                    : money(p.cost)
            ] : []),

            p.stock,

            `<span class="tag ${p.stock <= 5 ? 'low' : ''}">
                ${p.stock === 0
                    ? 'Em falta'
                    : p.stock <= 5
                        ? 'Baixo'
                        : 'Disponível'}
            </span>`,

            ...(admin ? [`
                <button
                    class="secondary"
                    onclick="productForm(${p.id})"
                >
                    Editar
                </button>

                <button
                    class="danger"
                    onclick="removeProduct(${p.id})"
                >
                    Excluir
                </button>
            `] : [])
        ])
    );
}


// CATÁLOGO DA LOJA VIRTUAL

function catalog(list) {

    if (!list.length) {
        return '<div class="panel">Nenhum produto encontrado.</div>';
    }

    return `
        <div class="catalog">

            ${list.map(p => `

                <div class="card store-product">

                    ${isOffer(p) ? `
                        <span class="offer-label">
                            OFERTA
                        </span>
                    ` : ''}

                    <div
                        class="product-photo"
                        onclick="productDetails(${p.id})"
                    >
                        ${productImage(p)}
                    </div>

                    <small>
                        ${esc(p.brand || p.category)}
                    </small>

                    <h3>${esc(p.name)}</h3>

                    ${priceHTML(p)}

                    <p>
                        ${p.stock > 0
                            ? 'Em estoque'
                            : 'Produto indisponível'}
                    </p>

                    <button
                        class="secondary"
                        onclick="productDetails(${p.id})"
                    >
                        Ver detalhes
                    </button>

                    <button
                        ${p.stock > 0 ? '' : 'disabled'}
                        onclick="add(${p.id})"
                    >
                        Adicionar ao carrinho
                    </button>

                </div>

            `).join('')}

        </div>
    `;
}


// DETALHES DOS PRODUTOS

function productDetails(id) {

    const p = products.find(x => x.id === id);

    if (!p) return;

    const f = $('#form');

    f.onsubmit = event => event.preventDefault();

    f.innerHTML = `

        <div class="product-details">

            ${productImage(p)}

            <small>${esc(p.category)}</small>

            <h2>${esc(p.name)}</h2>

            <p>
                Marca: ${esc(p.brand || 'Não informada')}
            </p>

            <p>
                Modelo: ${esc(p.model || 'Não informado')}
            </p>

            ${priceHTML(p)}

            <p>${p.stock} unidades disponíveis</p>

            <hr>

            <h3>Descrição</h3>

            <p style="white-space:pre-wrap">${esc(
                p.description || 'Descrição não informada.'
            )}</p>

            <h3>Especificações técnicas</h3>

            <p style="white-space:pre-wrap">${esc(
                p.specifications || 'Não informadas.'
            )}</p>

            <h3>Garantia</h3>

            <p>${esc(p.warranty || 'Não informada.')}</p>

            <div class="actions">

                ${!admin ? `
                    <button
                        type="button"
                        ${p.stock ? '' : 'disabled'}
                        onclick="add(${p.id})"
                    >
                        Adicionar ao carrinho
                    </button>
                ` : ''}

                <button
                    type="button"
                    class="secondary"
                    onclick="document.querySelector('#modal').close()"
                >
                    Fechar
                </button>

            </div>

        </div>
    `;

    $('#modal').showModal();
}


// PESQUISA E FILTROS

function filters() {

    return `
        <div class="filters">

            <input
                id="search"
                placeholder="Buscar produto, marca ou modelo..."
                oninput="filter()"
            >

            <select id="category" onchange="filter()">

                <option value="">
                    Todas as categorias
                </option>

                ${[...new Set(products.map(p => p.category))]
                    .map(c => `
                        <option>${esc(c)}</option>
                    `).join('')}

            </select>

            <select id="sort" onchange="filter()">

                <option value="">Ordenar por</option>
                <option value="low">Menor preço</option>
                <option value="high">Maior preço</option>
                <option value="offer">Maior desconto</option>

            </select>

        </div>

        <div id="results"></div>
    `;
}


function filter() {

    const query = $('#search').value.toLowerCase();

    const category = $('#category').value;

    const sort = $('#sort').value;

    let list = products.filter(p => {

        const text = [
            p.name,
            p.brand,
            p.model,
            p.category
        ].join(' ').toLowerCase();

        return text.includes(query)

            && (!category || p.category === category)

            && (page !== 'Ofertas' || isOffer(p));
    });

    if (sort === 'low') {
        list.sort((a, b) => priceOf(a) - priceOf(b));
    }

    if (sort === 'high') {
        list.sort((a, b) => priceOf(b) - priceOf(a));
    }

    if (sort === 'offer') {
        list.sort(
            (a, b) => b.discount_percent - a.discount_percent
        );
    }

    $('#results').innerHTML =

        client || page === 'Nova venda'

            ? catalog(list)

            : productTable(list);
}


// CARRINHO DE COMPRAS

function cartCount() {

    return Object.values(cart).reduce((a, b) => a + b, 0);
}


function updateCartCount() {

    const badge = $('#cartCount');

    if (badge) badge.textContent = cartCount();
}


function add(id) {

    const p = products.find(x => x.id === id);

    if (!p) return;

    if ((cart[id] || 0) >= p.stock) {

        return toast('Limite de estoque atingido.');
    }

    cart[id] = (cart[id] || 0) + 1;

    updateCartCount();

    if (appliedCoupon) {

        appliedCoupon = null;

        toast('Produto adicionado. Aplique o cupom novamente.');

    } else {

        toast('Produto adicionado ao carrinho.');
    }

    if (page === 'Nova venda' || page === 'Carrinho') {
        renderCart();
    }
}

function qty(id, quantity) {

    const p = products.find(x => x.id === id);

    if (quantity <= 0) {

        delete cart[id];

    } else {

        if (!p || quantity > p.stock) {
            return toast('Estoque insuficiente.');
        }

        cart[id] = quantity;
    }

    if (appliedCoupon) {

        appliedCoupon = null;

        toast('Carrinho alterado. Aplique o cupom novamente.');
    }

    updateCartCount();

    renderCart();
}

function cartItems() {

    return Object.entries(cart)

        .map(([id, quantity]) => [

            products.find(p => p.id === Number(id)),

            quantity
        ])

        .filter(item => item[0]);
}


function cartTotals() {

    const items = cartItems();

    const original = items.reduce(
        (sum, [p, q]) => sum + p.price * q,
        0
    );

    const subtotal = items.reduce(
        (sum, [p, q]) => sum + priceOf(p) * q,
        0
    );

    const promotionalDiscount = original - subtotal;

    const couponDiscount = appliedCoupon
        ? Math.min(
            subtotal,
            Math.max(0, Number(appliedCoupon.discount) || 0)
        )
        : 0;

    return {
        original,
        subtotal,
        promotionalDiscount,
        couponDiscount,
        total: subtotal - couponDiscount
    };
}
function summaryHTML() {

    const t = cartTotals();

    return `

        <div class="summary-line">
            <span>Subtotal original</span>
            <strong>${money(t.original)}</strong>
        </div>

        <div class="summary-line">
            <span>Descontos promocionais</span>
            <strong>- ${money(t.promotionalDiscount)}</strong>
        </div>

        <div class="summary-line">
            <span>Desconto do cupom</span>
            <strong>- ${money(t.couponDiscount)}</strong>
        </div>

        <div class="summary-line">
            <span>Frete</span>
            <strong>Grátis (simulação)</strong>
        </div>

        <hr>

        <div class="summary-line">
            <span>Total a pagar</span>
            <strong class="total">${money(t.total)}</strong>
        </div>
    `;
}


function renderCart() {

    const el = $('#cart');

    if (!el) return;

    const items = cartItems();

    el.innerHTML = `

        <h2>Produtos no carrinho</h2>

        ${items.map(([p, q]) => `

            <div class="cart-item">

                ${productImage(p, true)}

                <div>
                    <h3>${esc(p.name)}</h3>
                    <p>${money(priceOf(p))} por unidade</p>
                    <strong>${money(priceOf(p) * q)}</strong>
                </div>

                <div class="actions">

                    <button
                        class="secondary"
                        onclick="qty(${p.id},${q - 1})"
                    >
                        −
                    </button>

                    <span>${q}</span>

                    <button
                        class="secondary"
                        onclick="qty(${p.id},${q + 1})"
                    >
                        +
                    </button>

                    <button
                        class="danger"
                        onclick="qty(${p.id},0)"
                    >
                        Remover
                    </button>

                </div>

            </div>

        `).join('') || '<p>Seu carrinho está vazio.</p>'}

        <hr>

        <h2>Resumo da compra</h2>

        ${summaryHTML()}

        <button
            ${items.length ? '' : 'disabled'}
            onclick="checkout()"
        >
            Continuar para pagamento
        </button>

    `;
}


// CUPONS DE DESCONTO

function couponForm(id) {

    const c = coupons.find(x => x.id === id) || {};

    modal(

        id ? 'Editar cupom' : 'Criar cupom',

        field(
            'Código do cupom',
            'code',
            c.code || '',
            'text',
            'required maxlength="40" placeholder="GEAR10"'
        )

        + select(
            'Tipo de desconto',
            'type',
            ['Percentual (%)', 'Valor fixo (R$)'],
            c.type === 'fixed'
                ? 'Valor fixo (R$)'
                : 'Percentual (%)'
        )

        + field(
            'Valor do desconto',
            'discount',
            c.type === 'fixed'
                ? c.discount / 100
                : c.discount ?? 10,
            'number',
            'min="0.01" step="0.01" required'
        )

        + field(
            'Compra mínima (R$)',
            'min_purchase',
            (c.min_purchase || 0) / 100,
            'number',
            'min="0" step="0.01" required'
        )

        + field(
            'Data de validade',
            'expires',
            c.expires || '',
            'date'
        )

        + field(
            'Limite de utilizações',
            'max_uses',
            id ? (c.max_uses ?? '') : 100,
            'number',
            'min="1" step="1"'
        )

        + '<small>Deixe o limite vazio para utilizações ilimitadas.</small>',

        async d => {

            const tipo = d.type === 'Valor fixo (R$)'
                ? 'fixed'
                : 'percent';

            const valor = Number(d.discount);

            if (!Number.isFinite(valor) || valor <= 0) {
                throw Error('Informe um desconto válido.');
            }

            if (
                tipo === 'percent' &&
                (!Number.isInteger(valor) || valor > 100)
            ) {
                throw Error(
                    'Informe um percentual inteiro entre 1 e 100.'
                );
            }

            await api(
                'coupons' + (id ? '/' + id : ''),
                id ? 'PUT' : 'POST',
                {
                    code: d.code.trim().toUpperCase(),
                    type: tipo,

                    discount: tipo === 'fixed'
                        ? Math.round(valor * 100)
                        : valor,

                    min_purchase: Math.round(
                        Number(d.min_purchase) * 100
                    ),

                    expires: d.expires || null,

                    max_uses: d.max_uses === ''
                        ? null
                        : Number(d.max_uses)
                }
            );
        }
    );
}

async function toggleCoupon(id, active) {

    try {

        await api(
            'coupons/' + id,
            'PUT',
            { active }
        );

        toast('Cupom atualizado.');

        await go('Promoções');

    } catch (error) {

        toast(error.message);
    }
}


async function applyCoupon() {

    const input = $('#couponInput');

    const code = input.value.trim().toUpperCase();

    if (!code) {
        return toast('Informe um cupom.');
    }

    const subtotal = cartItems().reduce(
        (total, [p, q]) => total + priceOf(p) * q,
        0
    );

    const button = $('#applyCouponButton');

    button.disabled = true;

    try {

        const result = await api(
            'coupons/validate',
            'POST',
            {
                code,
                subtotal
            }
        );

        if (page !== 'Checkout') return;

        appliedCoupon = result;

        $('#couponMessage').textContent =
            'Cupom ' + result.code +
            ' aplicado! Desconto de ' +
            money(result.discount) + '.';

        $('#couponMessage').style.color = '#16a34a';

        $('#checkoutSummary').innerHTML = summaryHTML();

        updatePayment();

        toast('Cupom aplicado com sucesso.');

    } catch (error) {

        appliedCoupon = null;

        if (page === 'Checkout') {

            $('#couponMessage').textContent = error.message;

            $('#couponMessage').style.color = '#dc2626';

            $('#checkoutSummary').innerHTML = summaryHTML();

            updatePayment();
        }

    } finally {

        button.disabled = false;
    }
}
function clearCoupon() {

    appliedCoupon = null;

    $('#couponInput').value = '';

    $('#couponMessage').textContent = '';

    $('#checkoutSummary').innerHTML = summaryHTML();

    updatePayment();
}


// TELA DE PAGAMENTO

function checkout() {

    if (!cartItems().length) {

        return toast('Seu carrinho está vazio.');
    }

    go('Checkout');
}


function checkoutHTML(profile) {

    return `

        ${heading(
            'Finalizar compra',
            'Confira seus dados e escolha a forma de pagamento.'
        )}

        <div class="checkout-steps">
            <span>✓ Carrinho</span>
            <span>2. Pagamento</span>
            <span>3. Confirmação</span>
        </div>

        <form id="checkoutForm">

            <div class="checkout-grid">

                <div>

                    ${client ? `

                        <div class="panel">

                            <h2>Endereço de entrega</h2>

                            ${field(
                                'CEP',
                                'cep',
                                '',
                                'text',
                                'required pattern="[0-9]{5}-?[0-9]{3}" placeholder="00000-000"'
                            )}

                            ${field(
                                'Rua ou avenida',
                                'street',
                                profile.address || '',
                                'text',
                                'required'
                            )}

                            <div class="split">

                                ${field(
                                    'Número',
                                    'number',
                                    '',
                                    'text',
                                    'required'
                                )}

                                ${field(
                                    'Complemento',
                                    'complement'
                                )}

                            </div>

                            ${field(
                                'Bairro',
                                'district',
                                '',
                                'text',
                                'required'
                            )}

                            ${field(
                                'Cidade',
                                'city',
                                '',
                                'text',
                                'required'
                            )}

                            ${field(
                                'Estado (UF)',
                                'state',
                                '',
                                'text',
                                'required maxlength="2" minlength="2"'
                            )}

                        </div>

                    ` : ''}

                    <div class="panel">

                        <h2>Forma de pagamento</h2>

                        <div class="payment-options">

                            ${[
                                'Pix',
                                'Crédito',
                                'Débito',
                                'Boleto',
                                ...(!client ? ['Dinheiro'] : [])
                            ].map((method, index) => `

                                <label class="payment-option">

                                    <input
                                        type="radio"
                                        name="method"
                                        value="${method}"
                                        ${index === 0 ? 'checked' : ''}
                                        onchange="updatePayment()"
                                    >

                                    <span>
                                    <i data-lucide="${{
    'Pix': 'qr-code',
    'Crédito': 'credit-card',
    'Débito': 'wallet',
    'Boleto': 'barcode',
    'Dinheiro': 'banknote'
}[method]}"></i>

${method}
                                    </span>

                                </label>

                            `).join('')}

                        </div>

                        <div id="paymentDetails"></div>

                        <p>
                            Ambiente de demonstração.
                            Nenhuma cobrança bancária será realizada.
                        </p>

                    </div>

                </div>

                <div>

                    <div class="panel checkout-summary">

                        <h2>Resumo do pedido</h2>

                        ${cartItems().map(([p, q]) => `

                            <div class="cart-item">

                                ${productImage(p, true)}

                                <div>
                                    <strong>${esc(p.name)}</strong>
                                    <p>Quantidade: ${q}</p>
                                    <strong>
                                        ${money(priceOf(p) * q)}
                                    </strong>
                                </div>

                            </div>

                        `).join('')}

                        <hr>

                        <label>Cupom de desconto</label>

                        <div class="actions">

                            <input
                                id="couponInput"
                                placeholder="Digite seu cupom"
                                value="${esc(appliedCoupon?.code || '')}"
                            >

                            <button
                                id="applyCouponButton"
                                type="button"
                                onclick="applyCoupon()"
                            >
                                Aplicar
                            </button>

                            <button
                                type="button"
                                class="secondary"
                                onclick="clearCoupon()"
                            >
                                Remover cupom
                            </button>

                        </div>

                        <p id="couponMessage"></p>

                        <div id="checkoutSummary">
                            ${summaryHTML()}
                        </div>

                        <button
                            id="finishOrder"
                            type="submit"
                            class="finish-order"
                        >
                            Confirmar pedido
                        </button>

                        <button
                            type="button"
                            class="secondary"
                            onclick="go('${client ? 'Carrinho' : 'Nova venda'}')"
                        >
                            Voltar ao carrinho
                        </button>

                    </div>

                </div>

            </div>

        </form>
    `;
}


function updatePayment() {

    const selected = document.querySelector(
        'input[name="method"]:checked'
    );

    const details = $('#paymentDetails');

    if (!selected || !details) return;

    const previous = $('#installments')?.value || '1';

    const total = cartTotals().total;

    if (selected.value === 'Crédito') {

        details.innerHTML = `

            <label>

                Parcelamento sem juros (simulação)

                <select id="installments" name="installments">

                    ${Array.from({ length: 12 }, (_, index) => {

                        const n = index + 1;

                        const base = Math.floor(total / n);

                        const remainder = total % n;

                        const text = remainder
                            ? `${n}x — parcelas de ${money(base)} a ${money(base + 1)}`
                            : `${n}x de ${money(base)}`;

                        return `
                            <option
                                value="${n}"
                                ${String(n) === previous ? 'selected' : ''}
                            >
                                ${text}
                            </option>
                        `;

                    }).join('')}

                </select>

            </label>

            <p>Não informe dados reais do cartão.</p>
        `;

    } else if (selected.value === 'Pix') {

        details.innerHTML = `

            <div class="payment-info">
                <h3>Pagamento via Pix</h3>
                <p>Valor: ${money(total)}</p>
                <p>Pix simulado. Nenhum QR Code real será gerado.</p>
            </div>
        `;

    } else if (selected.value === 'Boleto') {

        details.innerHTML = `

            <div class="payment-info">
                <h3>Boleto bancário</h3>
                <p>Valor: ${money(total)}</p>
                <p>Boleto simulado, sem código de cobrança real.</p>
            </div>
        `;

    } else {

        details.innerHTML = `

            <div class="payment-info">
                <h3>${esc(selected.value)}</h3>
                <p>Valor: ${money(total)}</p>
                <p>Registro manual de pagamento.</p>
            </div>
        `;
    }
}


// FINALIZAR PEDIDO

async function submitCheckout(event) {

    event.preventDefault();

    const button = $('#finishOrder');

    const couponButton = $('#applyCouponButton');

    if (couponButton?.disabled) {

        return toast('Aguarde a validação do cupom.');
    }

    button.disabled = true;

    button.textContent = 'Processando...';

    try {

        const d = Object.fromEntries(
            new FormData(event.target)
        );

        const address = client

            ? [
                d.street,
                'Nº ' + d.number,
                d.complement,
                d.district,
                d.city,
                d.state.toUpperCase(),
                'CEP ' + d.cep
            ].filter(Boolean).join(', ')

            : '';

        const result = await api('sales', 'POST', {

            method: d.method,

            installments: d.method === 'Crédito'
                ? Number(d.installments || 1)
                : 1,

            address,

            coupon: appliedCoupon?.code || '',

            items: cartItems().map(([p, quantity]) => ({
                id: p.id,
                qty: quantity
            }))
        });

        lastOrder = result;

        cart = {};

        appliedCoupon = null;

        updateCartCount();

        await go('Confirmação');

    } catch (error) {

        toast(error.message);

    } finally {

        button.disabled = false;

        button.textContent = 'Confirmar pedido';
    }
}


// CONFIRMAÇÃO DO PEDIDO

function confirmationHTML() {

    if (!lastOrder) {

        return '<div class="panel">Nenhum pedido recente.</div>';
    }

    return `

        <div class="panel order-confirmation">

            <div class="success-icon">✓</div>

            <h1>Pedido registrado com sucesso!</h1>

            <p>Obrigado por comprar na GearFlow.</p>

            <h2>Pedido #${lastOrder.id}</h2>

            <p>
                Forma de pagamento:
                ${esc(lastOrder.method)}
            </p>

            <p>
                Situação:
                ${esc(lastOrder.status)}
            </p>

            <p>Desconto do cupom: ${money(lastOrder.discount)}</p>

            <h2>${money(lastOrder.total)}</h2>

            <p>
                Este pedido foi registrado em ambiente de
                demonstração. Nenhuma cobrança real foi efetuada.
            </p>

            <div class="actions">

                <button
                    onclick="go('${client ? 'Meus pedidos' : 'Histórico'}')"
                >
                    Acompanhar pedido
                </button>

                <button
                    class="secondary"
                    onclick="go('${client ? 'Início' : 'Nova venda'}')"
                >
                    Continuar comprando
                </button>

            </div>

        </div>
    `;
}


// DETALHES DOS PEDIDOS

function details(id) {

    const s = sales.find(x => x.id === id);

    if (!s) return;

    const f = $('#form');

    f.onsubmit = event => event.preventDefault();

    f.innerHTML = `

        <h2>Pedido #${id}</h2>

        <p>Situação: ${esc(s.status)}</p>

        <p>Pagamento: ${esc(s.method)}</p>

        <p>Parcelas: ${s.installments}x</p>

        <p>Endereço: ${esc(s.address)}</p>

        <hr>

        ${s.items.map(i => `

            <p>
                ${esc(i.name)} × ${i.qty}
                — ${money(i.price * i.qty)}
            </p>

        `).join('')}

        <p>Cupom: ${esc(s.coupon || 'Não utilizado')}</p>

        <p>Desconto: ${money(s.discount)}</p>

        <h2>Total: ${money(s.total)}</h2>

        <button
            type="button"
            onclick="document.querySelector('#modal').close()"
        >
            Fechar
        </button>
    `;

    $('#modal').showModal();
}


function statusForm(id) {

    modal(

        'Atualizar pedido',

        select(
            'Situação',
            'status',
            ['Concluído', 'Enviado', 'Cancelado']
        ),

        d => api('sales/' + id, 'PUT', d)
    );
}


function salesTable() {

    return table(

        [
            'Pedido',
            'Data',
            'Responsável',
            'Total',
            'Pagamento',
            'Situação',
            'Ações'
        ],

        sales.map(s => [

            '#' + s.id,

            esc(s.created),

            esc(s.buyer),

            money(s.total),

            esc(s.method),

            esc(s.status),

            `
                <button
                    class="secondary"
                    onclick="details(${s.id})"
                >
                    Detalhes
                </button>

                ${admin && s.status !== 'Cancelado' ? `

                    <button onclick="statusForm(${s.id})">
                        Alterar
                    </button>

                ` : ''}
            `
        ])
    );
}


// GRÁFICOS FINANCEIROS

function financialChart(monthly = []) {

    if (!monthly.length) {

        return `
            <div class="panel">
                <h2>Desempenho financeiro</h2>
                <p>Ainda não existem vendas concluídas.</p>
            </div>
        `;
    }

    const values = monthly.slice(-12);

    const max = Math.max(
        1,
        ...values.map(m =>
            Math.max(m.revenue, Math.abs(m.profit))
        )
    );

    return `

        <div class="panel financial-chart">

            <h2>Faturamento e lucro mensal</h2>

            <p>
                Azul: faturamento · Laranja: lucro bruto
            </p>

            ${values.map(m => `

                <div class="chart-month">

                    <strong>${esc(m.month)}</strong>

                    <div class="chart-track">

                        <div
                            class="chart-bar revenue-bar"
                            style="
                                width:${m.revenue / max * 100}%;
                                height:18px;
                                background:#2563eb;
                            "
                        ></div>

                    </div>

                    <small>
                        Faturamento: ${money(m.revenue)}
                    </small>

                    <div class="chart-track">

                        <div
                            class="chart-bar profit-bar"
                            style="
                                width:${Math.abs(m.profit) / max * 100}%;
                                height:18px;
                                background:${m.profit < 0
                                    ? '#dc2626'
                                    : '#ff851b'};
                            "
                        ></div>

                    </div>

                    <small>
                        ${m.profit < 0 ? 'Prejuízo' : 'Lucro bruto'}:
                        ${money(m.profit)}
                        ${m.unknown_cost
                            ? ` · ${m.unknown_cost} venda(s) sem custo`
                            : ''}
                    </small>

                </div>

            `).join('')}

        </div>
    `;
}


function dashboardHTML(report) {

    return `

        ${heading(
            'Dashboard financeiro',
            'Acompanhe os resultados da GearFlow.'
        )}

        <div class="cards">

            ${metric(
                'Faturamento',
                money(report.revenue),
                'R$'
            )}

            ${metric(
                'Lucro bruto',
                report.unknown_cost
                    ? 'Parcial: ' + money(report.profit)
                    : money(report.profit),
                '↗'
            )}

            ${metric(
                'Vendas concluídas',
                report.total_sales,
                '▥'
            )}

            ${metric(
                'Clientes',
                report.customers,
                '♙'
            )}

        </div>

        <div class="finance-panel">

            <h2>Desempenho financeiro</h2>

            <p>Comparativo mensal de faturamento e lucro.</p>

            ${report.unknown_cost
                ? '<p>Existem vendas sem custo informado.</p>'
                : ''}

            ${report.monthly?.length ? `

                <div class="finance-filter">

    <label for="financeYear">Selecionar ano</label>

    <select id="financeYear">

        ${Array.from({ length: 5 }, (_, i) => {

            const year = new Date().getFullYear() - i;

            return `<option value="${year}">${year}</option>`;

        }).join('')}

    </select>

</div>
                <div class="finance-chart-container">
                    <canvas id="financialChart"></canvas>
                </div>

            ` : `
                <p>Ainda não existem vendas concluídas.</p>
            `}

        </div>

        <h2>Produtos mais vendidos</h2>

        ${table(
            ['Produto', 'Quantidade vendida'],
            report.best.map(p => [
                esc(p.name),
                p.qty
            ])
        )}

        <h2>Vendas recentes</h2>

        ${salesTable()}

    `;
}

// PÁGINA INICIAL DA LOJA

function storeHome() {

    const offers = products.filter(isOffer);

    return `

        <div class="banner store-banner">

            <small>GEARFLOW STORE</small>

            <h1>Tecnologia que eleva seu nível.</h1>

            <p>
                Encontre eletrônicos, periféricos e acessórios
                para seu setup.
            </p>

            <div class="actions">

                <button onclick="go('Produtos')">
                    Explorar produtos
                </button>

                <button
                    class="secondary"
                    onclick="go('Ofertas')"
                >
                    Ver ofertas
                </button>

            </div>

        </div>

        <div class="store-benefits cards">

            ${metric('Catálogo de eletrônicos', 'Tecnologia', '▣')}

            ${metric('Opções de pagamento', 'Até 12x', '▤')}

            ${metric('Acompanhe suas compras', 'Pedidos', '✓')}

        </div>

        <h2>Ofertas especiais</h2>

        ${offers.length
            ? catalog(offers.slice(0, 8))
            : '<p>Nenhuma oferta disponível no momento.</p>'}

        <h2>Produtos em destaque</h2>

        ${catalog(products.slice(0, 8))}

        <button
            class="secondary"
            onclick="go('Produtos')"
        >
            Ver todos os produtos
        </button>
    `;
}


// NAVEGAÇÃO ENTRE AS TELAS

async function go(p) {

    const currentNavigation = ++navigation;

    page = p;

    $('#nav').innerHTML = menus.map(m => `

        <button
            class="${m === p ? 'active' : ''}"
            onclick="go('${m}')"
        >

            ${icons[m]} &nbsp; ${m}

            ${m === 'Carrinho' ? `
                <span id="cartCount">
                    ${cartCount()}
                </span>
            ` : ''}

        </button>

    `).join('');

    if (window.lucide) {
    window.lucide.createIcons();
}
    const el = $('#content');

    el.innerHTML = '<p>Carregando...</p>';

    try {

        const loadedProducts = await api('products');

        if (currentNavigation !== navigation) return;

        products = loadedProducts;

        // Remover produtos que não estão mais no catálogo.

for (const id of Object.keys(cart)) {

    if (!products.some(p => p.id === Number(id))) {

        delete cart[id];

        appliedCoupon = null;

        toast('Um produto indisponível foi removido do carrinho.');
    }
}

        updateCartCount();

        if ([
            'Dashboard',
            'Vendas',
            'Histórico',
            'Meus pedidos',
            'Relatórios'
        ].includes(p)) {

            const loadedSales = await api('sales');

            if (currentNavigation !== navigation) return;

            sales = loadedSales;
        }


        // DASHBOARD

        if (p === 'Dashboard') {

            if (admin) {

                const report = await api('reports');

                if (currentNavigation !== navigation) return;

                el.innerHTML = dashboardHTML(report);

renderFinancialChart(report.monthly || []);

const financeYear = document.getElementById('financeYear');

if (financeYear) {

    financeYear.onchange = function () {

        renderFinancialChart(
            report.monthly || [],
            Number(this.value)
        );

    };
}
            } else {

                const valid = sales.filter(
                    s => s.status !== 'Cancelado'
                );

                const paid = valid.filter(
                    s => ['Concluído', 'Enviado'].includes(s.status)
                );

                el.innerHTML =

                    heading(
                        'Painel do vendedor',
                        'Acompanhe suas vendas.'
                    )

                    + `<div class="cards">

                        ${metric('Produtos', products.length, '▣')}

                        ${metric('Vendas registradas', valid.length, '▥')}

                        ${metric(
                            'Total concluído',
                            money(paid.reduce((a, s) => a + s.total, 0)),
                            'R$'
                        )}

                    </div>`

                    + salesTable();
            }
        }


        // INÍCIO DA LOJA

        else if (p === 'Início') {

            el.innerHTML = storeHome();
        }


        // PRODUTOS E OFERTAS

        else if ([
            'Produtos',
            'Ofertas',
            'Nova venda'
        ].includes(p)) {

            el.innerHTML =

                heading(
                    p,
                    'Encontre os produtos disponíveis.',
                    admin ? `
                        <button onclick="productForm()">
                            + Novo produto
                        </button>
                    ` : ''
                )

                + filters()

                + (p === 'Nova venda'
                    ? '<div class="panel" id="cart"></div>'
                    : '');

            filter();

            renderCart();
        }


        // CARRINHO

        else if (p === 'Carrinho') {

            el.innerHTML =

                heading(
                    'Meu carrinho',
                    'Revise os produtos antes do pagamento.'
                )

                + '<div class="panel" id="cart"></div>';

            renderCart();
        }


        // CHECKOUT

        else if (p === 'Checkout') {

            if (!cartItems().length) {

                return go(client ? 'Carrinho' : 'Nova venda');
            }

            const profile = await api('profile');

            if (currentNavigation !== navigation) return;

            el.innerHTML = checkoutHTML(profile);

if (window.lucide) {
    window.lucide.createIcons();
}

            updatePayment();

            $('#checkoutForm').onsubmit = submitCheckout;
        }


        // CONFIRMAÇÃO

        else if (p === 'Confirmação') {

            el.innerHTML = confirmationHTML();
        }


        // ESTOQUE

        else if (p === 'Estoque') {

            const movements = await api('stock');

            if (currentNavigation !== navigation) return;

            el.innerHTML =

                heading(
                    'Estoque',
                    'Controle entradas e saídas.'
                )

                + table(

                    ['Foto', 'Produto', 'Quantidade', 'Ação'],

                    products.map(p => [

                        productImage(p, true),

                        esc(p.name),

                        p.stock,

                        `<button onclick="stockForm(${p.id})">
                            Movimentar
                        </button>`
                    ])
                )

                + '<h2>Movimentações</h2>'

                + table(

                    ['Produto', 'Quantidade', 'Motivo', 'Data'],

                    movements.map(m => [

                        esc(m.name),

                        m.delta,

                        esc(m.reason),

                        esc(m.created)
                    ])
                );
        }


        // USUÁRIOS

        else if (p === 'Usuários') {

            const loadedUsers = await api('users');

            if (currentNavigation !== navigation) return;

            users = loadedUsers;

            el.innerHTML =

                heading(
                    'Usuários',
                    'Gerencie contas e permissões.',
                    `<button onclick="userForm()">
                        + Novo usuário
                    </button>`
                )

                + table(

                    ['Nome', 'E-mail', 'Perfil', 'Situação', 'Ação'],

                    users.map(u => [

                        esc(u.name),

                        esc(u.email),

                        esc(u.role),

                        u.active ? 'Ativo' : 'Bloqueado',

                        `<button
                            class="secondary"
                            onclick="userForm(${u.id})"
                        >
                            Editar
                        </button>`
                    ])
                );
        }


        // PROMOÇÕES E CUPONS

        else if (p === 'Promoções') {

            const loadedCoupons = await api('coupons');

            if (currentNavigation !== navigation) return;

            coupons = loadedCoupons;

            el.innerHTML =

                heading(
                    'Promoções e cupons',
                    'Gerencie descontos da loja.',
                    `<button onclick="couponForm()">
                        + Criar cupom
                    </button>`
                )

                + `<div class="cards">

                    ${metric(
                        'Produtos em oferta',
                        products.filter(isOffer).length,
                        '%'
                    )}

                    ${metric(
                        'Cupons habilitados',
                        coupons.filter(c => c.active).length,
                        '▤'
                    )}

                </div>`

                + '<h2>Cupons cadastrados</h2>'

                + table(

                    [
                        'Código',
                        'Desconto',
                        'Validade',
                        'Utilizações',
                        'Situação',
                        'Ação'
                    ],

                    coupons.map(c => [

    esc(c.code),

    c.type === 'fixed'
        ? money(c.discount)
        : c.discount + '%',

    esc(c.expires || 'Sem validade definida'),

    (c.uses || 0) + ' / ' + (c.max_uses ?? 'Ilimitado'),

    c.active ? 'Habilitado' : 'Desativado',

    `
        <button
            class="secondary"
            onclick="couponForm(${c.id})"
        >
            Editar
        </button>

        <button
            class="${c.active ? 'danger' : 'secondary'}"
            onclick="toggleCoupon(${c.id},${c.active ? 0 : 1})"
        >
            ${c.active ? 'Desativar' : 'Ativar'}
        </button>
    `
]))

                + '<h2>Produtos em promoção</h2>'

                + productTable(products.filter(isOffer))

                + `<button
                    class="secondary"
                    onclick="go('Produtos')"
                >
                    Gerenciar preços promocionais
                </button>`;
        }


        // RELATÓRIOS

        else if (p === 'Relatórios') {

            const report = await api('reports');

            const movements = await api('stock');

            if (currentNavigation !== navigation) return;

            el.innerHTML =

                dashboardHTML(report)

                + '<h2>Estoque baixo ou em falta</h2>'

                + productTable(
                    products.filter(p => p.stock <= 5)
                )

                + '<h2>Movimentações de estoque</h2>'

                + table(

                    ['Produto', 'Quantidade', 'Motivo', 'Data'],

                    movements.map(m => [

                        esc(m.name),

                        m.delta,

                        esc(m.reason),

                        esc(m.created)
                    ])
                );
        }


        // PERFIL

        else if (p === 'Perfil') {

            const u = await api('profile');

            if (currentNavigation !== navigation) return;

            el.innerHTML =

                heading(
                    'Meu perfil',
                    'Gerencie seus dados pessoais.'
                )

                + `

                    <div class="panel">

                        <form id="profile">

                            ${field(
                                'Nome',
                                'name',
                                u.name,
                                'text',
                                'required'
                            )}

                            ${field(
                                'E-mail',
                                'email',
                                u.email,
                                'email',
                                'required'
                            )}

                            ${field(
                                'Endereço',
                                'address',
                                u.address
                            )}

                            ${field(
                                'Senha atual',
                                'current',
                                '',
                                'password'
                            )}

                            ${field(
                                'Nova senha',
                                'password',
                                '',
                                'password',
                                'minlength="6"'
                            )}

                            <button>
                                Salvar alterações
                            </button>

                        </form>

                    </div>
                `;

            $('#profile').onsubmit = async event => {

                event.preventDefault();

                try {

                    await api(
                        'profile',
                        'PUT',
                        Object.fromEntries(
                            new FormData(event.target)
                        )
                    );

                    toast('Perfil atualizado.');

                } catch (error) {

                    toast(error.message);
                }
            };
        }


        // VENDAS, HISTÓRICO E PEDIDOS

        else {

            el.innerHTML =

                heading(
                    p,
                    'Consulte seus pedidos e vendas.'
                )

                + salesTable();
        }

    } catch (error) {

        if (currentNavigation === navigation) {

            el.textContent = error.message;
        }
    }
}


// SAIR DA CONTA

$('#logout').onclick = async () => {

    try {

        await api('logout', 'POST');

        location.href = '/';

    } catch (error) {

        toast(error.message);
    }
};


// INICIAR O SISTEMA

go(menus[0]);
// =========================================
// GEARFLOW PREMIUM - MODO CLARO E ESCURO
// =========================================

function updateThemeButton() {

    const button = document.getElementById('themeToggle');

    if (!button) return;

    const dark = document.documentElement
        .getAttribute('data-theme') === 'dark';

    button.innerHTML = dark
        ? '<i data-lucide="sun"></i>'
        : '<i data-lucide="moon"></i>';

    button.title = dark
        ? 'Ativar modo claro'
        : 'Ativar modo escuro';

    button.setAttribute('aria-label', button.title);

    if (window.lucide) {

        window.lucide.createIcons();

    } else {

        button.textContent = dark ? '☀' : '☾';
    }
}


function toggleTheme() {

    const current = document.documentElement
        .getAttribute('data-theme');

    const next = current === 'dark'
        ? 'light'
        : 'dark';

    document.documentElement.setAttribute(
        'data-theme',
        next
    );

    try {

        localStorage.setItem('gearflow-theme', next);

    } catch (error) {

        console.warn('Não foi possível salvar o tema.');
    }

    updateThemeButton();
}


function createThemeButton() {

    if (document.getElementById('themeToggle')) return;

    const button = document.createElement('button');

    button.id = 'themeToggle';

    button.type = 'button';

    button.className = 'theme-toggle';

    button.onclick = toggleTheme;

    const container = document.querySelector(
        '.store-account'
    );

    const avatar = document.querySelector('.avatar');

    if (container) {

        container.prepend(button);

    } else if (avatar) {

        const actions = document.createElement('div');

        actions.className = 'header-actions';

        avatar.parentNode.insertBefore(actions, avatar);

        actions.appendChild(button);

        actions.appendChild(avatar);
    }

    updateThemeButton();
}


createThemeButton();
// =========================================
// GEARFLOW PREMIUM - MENU RECOLHÍVEL
// =========================================

function updateSidebarButton() {

    const button = document.getElementById(
        'sidebarToggle'
    );

    if (!button) return;

    const collapsed = document.body.classList
        .contains('sidebar-collapsed');

    button.innerHTML = collapsed
        ? '<i data-lucide="panel-left-open"></i>'
        : '<i data-lucide="panel-left-close"></i>';

    button.title = collapsed
        ? 'Expandir menu'
        : 'Minimizar menu';

    button.setAttribute(
        'aria-label',
        button.title
    );

    button.setAttribute(
        'aria-expanded',
        String(!collapsed)
    );

    if (window.lucide) {

        window.lucide.createIcons();

    } else {

        button.textContent = collapsed ? '»' : '«';
    }
}


function toggleSidebar() {

    const collapsed = document.body.classList
        .toggle('sidebar-collapsed');

    try {

        localStorage.setItem(
            'gearflow-sidebar',
            collapsed ? 'collapsed' : 'expanded'
        );

    } catch (error) {

        console.warn(
            'Não foi possível salvar o menu.'
        );
    }

    updateSidebarButton();
}


function createSidebarButton() {

    const sidebar = document.querySelector('.sidebar');

    const header = document.querySelector(
        '.management-header'
    );

    if (!sidebar || !header) return;

    if (document.getElementById('sidebarToggle')) return;

    const button = document.createElement('button');

    button.id = 'sidebarToggle';

    button.type = 'button';

    button.className = 'sidebar-toggle';

    button.onclick = toggleSidebar;

    const headerLeft = document.createElement('div');

    headerLeft.className = 'header-left';

    const greeting = header.firstElementChild;

    header.insertBefore(headerLeft, greeting);

    headerLeft.appendChild(button);

    if (greeting) {

        headerLeft.appendChild(greeting);
    }

    try {

        const saved = localStorage.getItem(
            'gearflow-sidebar'
        );

        if (saved === 'collapsed') {

            document.body.classList.add(
                'sidebar-collapsed'
            );
        }

    } catch (error) {

        console.warn(
            'Não foi possível recuperar o menu.'
        );
    }

    function prepareMenu() {

        sidebar.querySelectorAll('nav button')
            .forEach(button => {

                const name = button.textContent.trim();

                button.title = name;

                button.setAttribute(
                    'aria-label',
                    name
                );

                const icon = button.querySelector(
                    'svg, i[data-lucide]'
                );

                button.classList.toggle(
                    'has-menu-icon',
                    Boolean(icon)
                );

                if (icon && !button.querySelector('.menu-label')) {

                    const label = document.createElement('span');

                    label.className = 'menu-label';

                    label.textContent = name;

                    Array.from(button.childNodes)
                        .filter(node => node.nodeType === 3)
                        .forEach(node => node.remove());

                    button.appendChild(label);
                }
            });
    }

    prepareMenu();

    const nav = sidebar.querySelector('nav');

    if (nav) {

        const observer = new MutationObserver(() => {

            observer.disconnect();

            prepareMenu();

            observer.observe(nav, {
                childList: true,
                subtree: true
            });
        });

        observer.observe(nav, {
            childList: true,
            subtree: true
        });
    }

    updateSidebarButton();
}


createSidebarButton();
// =========================================
// GEARFLOW - GRÁFICO FINANCEIRO PREMIUM
// =========================================

let premiumFinancialChart = null;

function renderFinancialChart(
    monthly,
    year = new Date().getFullYear()
) {

    const months = Array.from({ length: 12 }, (_, i) => {

        const month = String(i + 1).padStart(2, '0');

        const key = `${year}-${month}`;

        return monthly.find(item => item.month === key) || {
            month: key,
            revenue: 0,
            profit: 0,
            unknown_cost: 0
        };

    });

    monthly = months;

    const canvas = document.getElementById('financialChart');

    if (!canvas || !window.Chart) return;

    if (premiumFinancialChart) {
        premiumFinancialChart.destroy();
    }

    const dark = document.documentElement
        .getAttribute('data-theme') === 'dark';

    const textColor = dark ? '#94a3b8' : '#64748b';

    const gridColor = dark ? '#334155' : '#e2e8f0';

    const labels = monthly.map(item => {

        const [year, month] = item.month.split('-');

        return `${month}/${year}`;
    });

    premiumFinancialChart = new Chart(canvas, {

        type: 'line',

        data: {

            labels: labels,

            datasets: [

                {
                    label: 'Faturamento',
                    data: monthly.map(item => item.revenue / 100),
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59,130,246,0.08)',
                    borderWidth: 3,
                    tension: 0.4,
                    fill: true,
                    pointRadius: 4,
                    pointHoverRadius: 7
                },

                {
                    label: 'Lucro bruto',
                    data: monthly.map(item =>
                        item.unknown_cost > 0
                            ? null
                            : item.profit / 100
                    ),
                    borderColor: '#ff851b',
                    backgroundColor: 'transparent',
                    borderWidth: 3,
                    tension: 0.4,
                    pointRadius: 4,
                    pointHoverRadius: 7
                }

            ]
        },

        options: {

            responsive: true,

            maintainAspectRatio: false,

            interaction: {
                mode: 'index',
                intersect: false
            },

            animation: {
                duration: 800
            },

            plugins: {

                legend: {

                    position: 'bottom',

                    labels: {
                        color: textColor,
                        usePointStyle: true,
                        padding: 25
                    }
                },

                tooltip: {

                    padding: 15,

                    callbacks: {

                        label: function(context) {

                            const value = context.parsed.y;

                            if (value === null) {
                                return 'Lucro não apurado';
                            }

                            return context.dataset.label
                                + ': '
                                + value.toLocaleString('pt-BR', {
                                    style: 'currency',
                                    currency: 'BRL'
                                });
                        }
                    }
                }
            },

            scales: {

                x: {

                    grid: {
                        display: false
                    },

                    ticks: {
                        color: textColor
                    }
                },

                y: {

                    beginAtZero: true,

                    grid: {
                        color: gridColor
                    },

                    ticks: {

                        color: textColor,

                        callback: function(value) {

                            return value.toLocaleString('pt-BR', {
                                style: 'currency',
                                currency: 'BRL'
                            });
                        }
                    }
                }
            }
        }
    });
}