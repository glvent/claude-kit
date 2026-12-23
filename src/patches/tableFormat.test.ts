import { describe, it, expect } from 'vitest';
import { writeTableFormat } from './tableFormat';

// Old shape (CC < 2.1.212): rows member access, T("top")/T("bottom") pushed around forEach
const OLD =
  'let[g,b,Q,F]={top:["\\u250C","\\u2500","\\u252C","\\u2510"],middle:["\\u251C","\\u2500","\\u253C","\\u2524"],bottom:["\\u2514","\\u2500","\\u2534","\\u2518"]}[S];' +
  'R.push(T("top")),A.rows.forEach((S,g)=>{if(R.push(...N(S,!1)),g<A.rows.length-1)R.push(T("middle"))}),R.push(T("bottom")),Math.max(1)';

// CC 2.1.335 shape, cut from chunk-n0nbgcy8.js
const NEW =
  'function z(H,F){let G=Math.max(...H.map((X)=>X.length),1),j=H.map((X)=>Math.floor((G-X.length)/2)),Y=[];for(let X=0;X<G;X++){let Q="\\u2502";for(let[te,pe]of H.entries()){let ne=j[te],le=X-ne,ae=le>=0&&le<pe.length?pe[le]:"",ue=P[te],Te=F?"center":o.align?.[te]??"left";Q+=" "+Yvs(ae,Ho(ae),ue,Te)+" \\u2502"}Y.push(Q)}return Y}function W(H){let[F,G,j,Y]={top:["\\u250C","\\u2500","\\u252C","\\u2510"],middle:["\\u251C","\\u2500","\\u253C","\\u2524"],bottom:["\\u2514","\\u2500","\\u2534","\\u2518"]}[H],X=F;return P.forEach((Q,te)=>{X+=G.repeat(Q+2),X+=te<P.length-1?j:Y}),X}if(V)return B();let D=[],_=W("middle");D.push(W("top")),U.forEach((H,F)=>{if(D.push(...z(H,F===0)),F===0||F<c.length)D.push(_)}),D.push(W("bottom"));let ee=ie(_);for(let H of D){if(H===_)continue;let F=ie(lr(H));if(F>ee)ee=F}if(ee>s-Re)return B();if(m>0)D.push(St(m));';

describe('writeTableFormat', () => {
  it('returns null for default', () => {
    expect(writeTableFormat(NEW, 'default')).toBeNull();
  });

  describe('old shape', () => {
    it('clean-top-bottom removes inter-row separators', () => {
      const out = writeTableFormat(OLD, 'clean-top-bottom')!;
      expect(out).toContain('A.rows.forEach((S,g)=>{R.push(...N(S,!1))})');
      expect(out).toContain('R.push(T("top"))');
    });
  });

  describe('CC 2.1.335 shape', () => {
    it('clean-top-bottom keeps the header rule and drops body-row rules', () => {
      const out = writeTableFormat(NEW, 'clean-top-bottom')!;
      expect(out).not.toBeNull();
      expect(out).toContain(
        'U.forEach((H,F)=>{if(D.push(...z(H,F===0)),F===0)D.push(_)})'
      );
      expect(out).not.toContain('F<c.length');
      expect(out).toContain('D.push(W("top"))');
      expect(out).toContain('D.push(W("bottom"))');
    });

    it('clean also drops top/bottom borders', () => {
      const out = writeTableFormat(NEW, 'clean')!;
      expect(out).toContain('F===0)D.push(_)');
      expect(out).not.toContain('D.push(W("top"))');
      expect(out).not.toContain('D.push(W("bottom"))');
      expect(out).toContain('top:["","","",""]');
      expect(out).toContain('bottom:["","","",""]');
      expect(out).toContain('let D=[],_=W("middle");U.forEach');
    });

    it('ascii switches borders and vertical separators', () => {
      const out = writeTableFormat(NEW, 'ascii')!;
      expect(out).toContain('middle:["|","-","|","|"]');
      expect(out).toContain('let Q="|"');
      expect(out).toContain('+" |"');
      expect(out).not.toContain('\\u2502');
      expect(out).toContain('F===0)D.push(_)');
      expect(out).not.toContain('D.push(W("top"))');
    });
  });
});
