// Original front views. Side and rear keys are shown face-on beside the shell.
const defs = `<defs>
 <linearGradient id="nsBody" x2=".8" y2="1">
 <stop stop-color="var(--shell-light)"/><stop offset=".46" stop-color="var(--shell)"/><stop offset="1" stop-color="var(--shell-edge)"/>
 </linearGradient>
 <radialGradient id="nsKey" cx=".35" cy=".2" r=".86">
 <stop stop-color="#52565d"/><stop offset=".72" stop-color="#25282d"/><stop offset="1" stop-color="#111217"/>
 </radialGradient>
 <linearGradient id="nsRim" x2="0" y2="1"><stop stop-color="#747981"/><stop offset="1" stop-color="#101217"/></linearGradient>
 <pattern id="nsTexture" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#030609"/></pattern>
</defs>`;
const text = (x,y,label,size) => `<text x="${x}" y="${y}" dy=".35em" font-size="${size}">${label}</text>`;
function key(name,x,y,r=17,label=name) {
  return `<g transform="translate(${x} ${y})" data-key="${name}">
    <circle r="${r+2}" cy="1" fill="#101114" stroke="url(#nsRim)" stroke-width="2"/>
    <circle class="ns-face" r="${r}"/>${text(0,0,label,Math.round(r*1.12))}</g>`;
}
function block(name,x,y,w,h,r=8,label=name) {
  return `<g transform="translate(${x} ${y})" data-key="${name}">
    <rect class="ns-face" width="${w}" height="${h}" rx="${r}" stroke="#13161c" stroke-width="2"/>
    ${text(w/2,h/2,label,Math.min(h-4,15))}</g>`;
}
function stick(side,x,y,color) {
  return `<g transform="translate(${x} ${y})">
    <circle r="49" fill="#131619" stroke="#13171d" stroke-width="2"/>
    <circle r="44" fill="#111318" stroke="${color}" stroke-width="5"/>
    <g data-key="${side}S" data-cap="${side}">
      <circle r="37" cy="3" fill="#090a0d"/>
      <circle r="36" class="ns-face" stroke="url(#nsRim)" stroke-width="3"/>
      <circle r="30" fill="none" stroke="#979ca3" opacity=".58" stroke-width="1.5"/>
      <circle r="27" fill="none" stroke="#05080b" opacity=".45" stroke-width="2"/>
    </g></g>`;
}
function cluster(left,x,y,gap,cross) {
  const keys = left ? ['Haut','Droite','Bas','Gauche'] : ['X','A','B','Y'];
  const shapes = [[0,-1],[1,0],[0,1],[-1,0]];
  return shapes.map(([a,b],i) => {
    const name = keys[i], label = left ? ['▲','▶','▼','◀'][i] : name;
    return cross ? block(name,x+a*30-15,y+b*30-15,30,30,4,label) :
      key(name,x+a*gap,y+b*gap,17,label);
  }).join('');
}
function joy(p) {
  const l = p.left, color = l ? '#1fb5e6' : '#ff6747';
  const mirror = l ? '' : 'translate(300 0) scale(-1 1)';
  const x = l ? 126 : 174;
  const railX = l ? 238 : 22;
  return `<g transform="${mirror}">
    <path d="M37 141Q37 63 137 60H205Q224 61 224 80V515Q224 527 210 527H150Q37 527 37 410Z" fill="#111318"/>
    <rect x="204" y="119" width="27" height="328" rx="8" fill="${p.second ? color : '#35373d'}"/>
    <path d="M41 151Q41 76 139 76H203Q220 76 220 95V509Q220 521 207 521H149Q41 521 41 408Z" fill="url(#nsBody)" stroke="#101822" stroke-opacity=".5" stroke-width="2"/>
    <path d="M50 161Q50 84 139 84H202" stroke="#fff" opacity=".24" stroke-width="3" fill="none"/>
    <circle cx="225" cy="326" r="4" fill="#101114"/>
    ${[0,1,2,3].map(i=>`<circle data-led="${i}" cx="225" cy="${273+i*10}" r="3" fill="#101114"/>`).join('')}
  </g>
  ${block(l?'ZL':'ZR',x-41,6,82,27,12)}
  ${block(l?'L':'R',x-60,37,120,28,12)}
  ${block(l?'SL':'SR',railX,183,40,58,12)}
  ${block(l?'SR':'SL',railX,351,40,58,12)}
  ${l ? block('−',159,103,34,13,3,'') : key('+',123,114,14,'+')}
  ${stick(l?'L':'R',x,l?192:334,p.second?color:'#35383d')}
  ${cluster(l,x,l?337:192,42,false)}
  ${l ? block('Capture',151,403,31,31,6,'●') : key('Home',132,418,17,'⌂')}
  ${p.second && !l ? block('C',117,459,30,27,7) : ''}`;
}
function pro(p) {
  return `<path d="M53 176Q72 74 188 85L258 95H402L472 85Q588 74 607 176C651 285 680 474 605 491Q565 503 516 414Q490 362 450 362H210Q170 362 144 414Q95 503 55 491C-20 474 9 285 53 176Z" fill="url(#nsBody)" stroke="#191d23" stroke-width="5"/>
  <path d="M59 174Q50 316 200 330L145 410Q95 502 55 485Q-20 474 59 174M601 174Q610 316 460 330L515 410Q565 502 605 485Q680 474 601 174" fill="url(#nsTexture)" opacity=".55"/>
  ${block('ZL',104,12,93,30,14)}${block('ZR',463,12,93,30,14)}
  ${block('L',75,49,139,35,16)}${block('R',446,49,139,35,16)}
  ${stick('L',152,177,'#555a60')}${stick('R',430,282,'#555a60')}
  ${cluster(true,231,283,34,true)}<rect x="216" y="268" width="30" height="30" fill="#22262d"/>
  ${cluster(false,508,179,43,false)}
  ${key('−',237,143,14)}${key('+',423,143,14)}
  ${block('Capture',279,158,29,29,5,'●')}${key('Home',366,172,16,'⌂')}
  ${p.second ? key('C',330,230,16)+block('GL',175,414,58,32)+block('GR',427,414,58,32) : ''}
  ${[0,1,2,3].map(i=>`<circle data-led="${i}" cx="${307+15*i}" cy="345" r="4" fill="#0c1012"/>`).join('')}`;
}
export function art(p) {
  const color = p.pro || p.second ? '#393e47' : p.left ? '#14bde1' : '#fe5148';
  const edge = p.pro || p.second ? '#16181e' : p.left ? '#0088b1' : '#bc2729';
  const light = p.pro || p.second ? '#5d636d' : p.left ? '#61ddf6' : '#ff8373';
  return `<svg role="img" aria-label="${p.label}" viewBox="0 0 ${p.pro?'660 510':'300 536'}" style="--shell:${color};--shell-light:${light};--shell-edge:${edge}" xmlns="http://www.w3.org/2000/svg">
  ${defs}${p.pro?pro(p):joy(p)}</svg>`;
}
