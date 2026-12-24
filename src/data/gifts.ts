import { assetUrl } from '../utils/assets';

export type GiftSender = 'boyfriend' | 'mom';
export type GiftShape = 'square' | 'tall' | 'wide';
export type ShakeSoundType = 'soft' | 'rattle' | 'boxy' | 'chime';
export type PaperStyleId =
  | 'midnight-stars'
  | 'cranberry-botanical'
  | 'emerald-tartan'
  | 'champagne-snow'
  | 'sapphire-constellation'
  | 'ivory-holly';

export interface GiftItem {
  id: string;
  order: number;
  title: string;
  /** 'boyfriend' = tuyo (5 regalos), 'mom' = de tu mamá (1 regalo: los audífonos) */
  from: GiftSender;
  fromLabel: string;
  toLabel: string;
  tagSubtitle: string;
  /** Foto real convertida del pedido de Temu */
  image: string;
  /** Modelo 3D real del regalo esculpido en Blender */
  modelPath: string;
  modelScale: number;
  shape: GiftShape;
  scale: [number, number, number];
  position: [number, number, number];
  rotationY: number;
  paperStyle: PaperStyleId;
  ribbonColor: string;
  boxColor: string;
  shakeSound: ShakeSoundType;
  shakeHint: string;
  guessOptions: [string, string, string];
  correctOptionIndex: 0 | 1 | 2;
  revealMessage: string;
  deliveryBadge: string;
}

export const GIFTS: GiftItem[] = [
  {
    id: 'gift-1',
    order: 1,
    title: 'Audífonos inalámbricos rosa',
    from: 'mom',
    fromLabel: 'De: Mi mamá 💛',
    toLabel: 'Para ti con cariño ✨',
    tagSubtitle: 'Un detalle muy especial',
    image: assetUrl('gifts/gift-earbuds.jpg'),
    modelPath: assetUrl('models/item_earbuds.glb'),
    modelScale: 1.05,
    shape: 'square',
    scale: [0.44, 0.44, 0.44],
    position: [-0.94, 0.012, 0.94],
    rotationY: 0.40,
    paperStyle: 'ivory-holly',
    ribbonColor: '#c94c68',
    boxColor: '#d9a4b0',
    shakeSound: 'boxy',
    shakeHint: 'Suena compacto y firmito, como un estuche pequeño con algo dentro…',
    guessOptions: [
      'Unos audífonos inalámbricos',
      'Un espejo compacto',
      'Un joyero portátil',
    ],
    correctOptionIndex: 0,
    revealMessage:
      'Mi mamá eligió estos audífonos rosa pastel con muchísimo cariño para que escuches tu música favorita donde quieras. ¡Feliz Navidad! 💛',
    deliveryBadge: 'Regalo especial · De mi mamá',
  },
  {
    id: 'gift-2',
    order: 2,
    title: 'Monedero de pollito peluche',
    from: 'boyfriend',
    fromLabel: 'De: Tu novio ❤️',
    toLabel: 'Para: Mi amor ✨',
    tagSubtitle: 'Pista: ¡es muy tierno!',
    image: assetUrl('gifts/gift-chick.jpg'),
    modelPath: assetUrl('models/item_chick_purse.glb'),
    modelScale: 1.05,
    shape: 'square',
    scale: [0.42, 0.40, 0.42],
    position: [0.02, 0.012, 1.28],
    rotationY: -0.14,
    paperStyle: 'champagne-snow',
    ribbonColor: '#8d1924',
    boxColor: '#8e6d2c',
    shakeSound: 'soft',
    shakeHint: 'Es blandito, livianito y casi no hace ruido al agitarlo…',
    guessOptions: [
      'Un monedero peludito',
      'Un llavero de peluche',
      'Un antifaz para dormir',
    ],
    correctOptionIndex: 0,
    revealMessage:
      '¡Lo vi y me dio demasiada ternura imaginarlo en tus manos! Ideal para guardar cositas lindas y recordarme cada vez que lo abras 🐥💛',
    deliveryBadge: 'Pedido de Temu · Modelo 3D real',
  },
  {
    id: 'gift-3',
    order: 3,
    title: 'Medias peluditas de vaquita',
    from: 'boyfriend',
    fromLabel: 'De: Tu novio ❤️',
    toLabel: 'Para: Mi amor ✨',
    tagSubtitle: 'Para tus días fríos',
    image: assetUrl('gifts/gift-socks.jpg'),
    modelPath: assetUrl('models/item_cow_socks.glb'),
    modelScale: 1.02,
    shape: 'wide',
    scale: [0.50, 0.34, 0.42],
    position: [0.96, 0.012, 0.90],
    rotationY: -0.44,
    paperStyle: 'emerald-tartan',
    ribbonColor: '#f0cf80',
    boxColor: '#13402c',
    shakeSound: 'soft',
    shakeHint: 'Muy suavecito y esponjoso, se siente como tela calentita…',
    guessOptions: [
      'Unas medias peluditas',
      'Unos guantes de invierno',
      'Una bufanda suave',
    ],
    correctOptionIndex: 0,
    revealMessage:
      'Para que siempre tengas los pies calientitos y con mucho estilo tierno en casa. ¡Prometo abrazarte mientras las estrenas! 🐮🤍',
    deliveryBadge: 'Pedido de Temu · Modelo 3D real',
  },
  {
    id: 'gift-4',
    order: 4,
    title: 'Set de perfiladores pastel',
    from: 'boyfriend',
    fromLabel: 'De: Tu novio ❤️',
    toLabel: 'Para: Mi amor ✨',
    tagSubtitle: 'Toque de belleza',
    image: assetUrl('gifts/gift-razors.jpg'),
    modelPath: assetUrl('models/item_razors.glb'),
    modelScale: 0.96,
    shape: 'tall',
    scale: [0.34, 0.56, 0.34],
    position: [-0.52, 0.012, 1.50],
    rotationY: 0.22,
    paperStyle: 'midnight-stars',
    ribbonColor: '#f4d489',
    boxColor: '#162844',
    shakeSound: 'rattle',
    shakeHint: 'Suenan varias piezecitas ligeras chocando suavemente entre sí…',
    guessOptions: [
      'Un set de brochas',
      'Un set de perfiladores de cejas',
      'Un kit de pinzas y limas',
    ],
    correctOptionIndex: 1,
    revealMessage:
      'Un detallito práctico en colores pastel para tu rutina de cuidado. Aunque ya estás preciosa siempre, quería consentirte ✨',
    deliveryBadge: 'Pedido de Temu · Modelo 3D real',
  },
  {
    id: 'gift-5',
    order: 5,
    title: 'Body crema off-shoulder',
    from: 'boyfriend',
    fromLabel: 'De: Tu novio ❤️',
    toLabel: 'Para: Mi amor ✨',
    tagSubtitle: 'Elegancia pura',
    image: assetUrl('gifts/gift-cream-body.jpg'),
    modelPath: assetUrl('models/item_cream_body.glb'),
    modelScale: 0.98,
    shape: 'wide',
    scale: [0.52, 0.36, 0.44],
    position: [0.56, 0.012, 1.44],
    rotationY: -0.30,
    paperStyle: 'sapphire-constellation',
    ribbonColor: '#f6d88f',
    boxColor: '#242352',
    shakeSound: 'soft',
    shakeHint: 'Peso medio y suave al moverlo, como una prenda doblada…',
    guessOptions: [
      'Un suéter tejido',
      'Un body crema elegante',
      'Una pijama satinada',
    ],
    correctOptionIndex: 1,
    revealMessage:
      'Apenas lo vi te imaginé con él y me enamoré todavía más. Te vas a ver espectacular cuando salgas conmigo 🤍✨',
    deliveryBadge: 'Pedido de Temu · Modelo 3D real',
  },
  {
    id: 'gift-6',
    order: 6,
    title: 'Body vino tinto con transparencias',
    from: 'boyfriend',
    fromLabel: 'De: Tu novio ❤️',
    toLabel: 'Para: Mi amor ✨',
    tagSubtitle: '¡El toque estrella!',
    image: assetUrl('gifts/gift-wine-body.jpg'),
    modelPath: assetUrl('models/item_wine_body.glb'),
    modelScale: 0.98,
    shape: 'square',
    scale: [0.46, 0.44, 0.46],
    position: [-1.24, 0.012, 0.28],
    rotationY: 0.72,
    paperStyle: 'cranberry-botanical',
    ribbonColor: '#ecc878',
    boxColor: '#56101a',
    shakeSound: 'soft',
    shakeHint: 'Delicado, suave y ligero… se siente como una prenda especial.',
    guessOptions: [
      'Un top de fiesta',
      'Un vestido corto',
      'Un body vino tinto con encaje/malla',
    ],
    correctOptionIndex: 2,
    revealMessage:
      '¡El último regalo tenía que ser inolvidable! Este color vino tinto te va a quedar increíble. ¡Te amo muchísimo, Feliz Navidad! ❤️🍷',
    deliveryBadge: 'Pedido de Temu · Modelo 3D real',
  },
];

export const FINALE_LETTER = {
  heading: 'Feliz Navidad, mi amor',
  subheading: 'Abriste todos tus regalos bajo el árbol ✨',
  body:
    'Quería regalarte algo único este 24: un pequeño bosque encantado solo para ti donde pudieras sacudir cada caja, adivinar qué escondía y rasgar el papel para descubrir tus sorpresas en 3D. Cada detalle fue elegido pensando en verte sonreír. ¡Que esta Navidad nos encuentre siempre juntos!',
  signature: 'Con todo mi amor, tu novio ❤️',
  momNote: 'Y un abrazo enorme también de parte de mi mamá con tus audífonos rosa 💛',
};
