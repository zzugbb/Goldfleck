import { MeshStandardMaterial } from 'three'

const finish = (name: string, color: string, roughness = 0.79, metalness = 0.04) =>
  new MeshStandardMaterial({ name, color, roughness, metalness })
export const material = {
  earth: finish('Brown cut earth', '#ebd1b9', 1, 0), gravel: finish('Compacted subbase', '#888073', .96, 0),
  subsoil: finish('Trench bedding', '#817768', .94, 0),
  concrete: finish('Cast concrete', '#cfc9be', .85, 0), paving: finish('Broom finished paving', '#dfd9ce', .9, 0),
  cladding: finish('Light zinc-coated cladding', '#a7aeaa', .49, .53),
  interior: finish('Painted interior liner', '#bdbbb0', .67, .02),
  steelLight: finish('Worn zinc and steel', '#8b9591', .46, .58),
  ivory: finish('Ivory powder coated enclosure', '#c9bca1', .55, .025),
  slip: finish('Cast raised tread', '#707671', .57, .52),
  label: finish('Stamped identification plate', '#afafa2', .63, .25),
  frameShade: finish('Darkened galvanized steel', '#778078', .57, .42),
  lid: finish('Ductile cast iron', '#414747', .64, .4),
  steel: finish('Galvanized steel', '#a6aca6', .43, .52),
  dark: finish('Dark graphite powder coat', '#415b53', .58, .04), gasket: finish('EPDM gasket', '#293230', .91),
  duct: finish('Graphite buried conduit', '#35393b', .63, 0),
  ductBore: finish('Tubular liner and inner socket', '#272a2a', .73, 0), ductCut: finish('Graphite conduit cut edge', '#686b65', .62),
  copper: finish('Copper compression terminal', '#b17b52', .47, .57), gray: finish('Cable jacket graphite', '#373b3e', .62),
  rubber: finish('Cable jacket black', '#25272a', .66), bands: [
    finish('Brown index sleeve', '#99614b'), finish('Black index sleeve', '#2a2e32'),
    finish('Grey index sleeve', '#a0a29b'), finish('Blue index sleeve', '#63859b'),
  ],
}
