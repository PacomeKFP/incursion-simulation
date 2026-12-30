// Petite couche au-dessus de WebGL2 : programmes, textures, cibles de rendu.
'use strict';
const GLX = {};
{
  const ENT = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp isampler2D;precision highp isampler2DArray;precision highp sampler3D;\n';
  GLX.init = (canvas) => {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) return null;
    if (!gl.getExtension('EXT_color_buffer_float')) return null;
    gl.getExtension('OES_texture_float_linear'); gl.getExtension('EXT_float_blend');
    GLX.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    GLX.vide = gl.createVertexArray();
    return (GLX.gl = gl);
  };
  GLX.prog = (nom, vs, fs) => {
    const gl = GLX.gl, p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(t); gl.shaderSource(s, ENT + src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s) || '', l = +(log.match(/0:(\d+)/) || [])[1];
        throw new Error(`${nom} : ${log.slice(0, 400)}\n${(ENT + src).split('\n').slice(l - 3, l + 1).join('\n')}`);
      }
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(nom + ' : ' + gl.getProgramInfoLog(p));
    const U = {}; let unite = 0;
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const a = gl.getActiveUniform(p, i), nomU = a.name.replace('[0]', ''), loc = gl.getUniformLocation(p, a.name);
      const T = a.type, G = gl;
      let f;
      if (T === G.FLOAT) f = a.size > 1 ? v => G.uniform1fv(loc, v) : v => G.uniform1f(loc, v);
      else if (T === G.FLOAT_VEC2) f = v => G.uniform2fv(loc, v); else if (T === G.FLOAT_VEC3) f = v => G.uniform3fv(loc, v); else if (T === G.FLOAT_VEC4) f = v => G.uniform4fv(loc, v);
      else if (T === G.INT || T === G.BOOL) f = v => G.uniform1i(loc, v); else if (T === G.INT_VEC2) f = v => G.uniform2iv(loc, v); else if (T === G.INT_VEC4) f = v => G.uniform4iv(loc, v);
      else if (T === G.FLOAT_MAT3) f = v => G.uniformMatrix3fv(loc, false, v); else if (T === G.FLOAT_MAT4) f = v => G.uniformMatrix4fv(loc, false, v);
      else { const u = unite++; f = t => { G.activeTexture(G.TEXTURE0 + u); G.bindTexture(t.cible, t.id); G.uniform1i(loc, u); }; }
      U[nomU] = f;
    }
    return { p, nom, U, met(o) { gl.useProgram(p); for (const k in o) if (U[k]) U[k](o[k]); return this; } };
  };
  GLX.tex = (w, h, fi, fo, ty, o = {}) => {
    const gl = GLX.gl, cible = o.couches ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, id = gl.createTexture();
    gl.bindTexture(cible, id); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const f = o.filtre || gl.NEAREST;
    gl.texParameteri(cible, gl.TEXTURE_MAG_FILTER, f === gl.LINEAR_MIPMAP_LINEAR ? gl.LINEAR : f); gl.texParameteri(cible, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(cible, gl.TEXTURE_WRAP_S, o.boucleS || gl.CLAMP_TO_EDGE); gl.texParameteri(cible, gl.TEXTURE_WRAP_T, o.boucleT || gl.CLAMP_TO_EDGE);
    if (o.couches) gl.texStorage3D(cible, 1, fi, w, h, o.couches);
    else if (o.image) gl.texImage2D(cible, 0, fi, fo, ty, o.image);
    else gl.texImage2D(cible, 0, fi, w, h, 0, fo, ty, o.donnees || null);
    if (f === gl.LINEAR_MIPMAP_LINEAR) gl.generateMipmap(cible);
    if (o.aniso && GLX.aniso) gl.texParameterf(cible, GLX.aniso.TEXTURE_MAX_ANISOTROPY_EXT, o.aniso);
    return { id, cible, w, h };
  };
  GLX.f16 = (w, h, lin = true) => GLX.tex(w, h, GLX.gl.RGBA16F, GLX.gl.RGBA, GLX.gl.HALF_FLOAT, { filtre: lin ? GLX.gl.LINEAR : GLX.gl.NEAREST });
  GLX.f32 = (w, h, d) => GLX.tex(w, h, GLX.gl.RGBA32F, GLX.gl.RGBA, GLX.gl.FLOAT, { donnees: d });
  GLX.prof = (w, h) => GLX.tex(w, h, GLX.gl.DEPTH_COMPONENT24, GLX.gl.DEPTH_COMPONENT, GLX.gl.UNSIGNED_INT);
  GLX.fbo = (cs, prof) => {
    const gl = GLX.gl, id = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, id);
    cs.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c.id, 0));
    if (prof) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, prof.id, 0);
    gl.drawBuffers(cs.length ? cs.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]);
    const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (s !== gl.FRAMEBUFFER_COMPLETE) throw new Error('cible de rendu incomplete ' + s);
    const r = cs[0] || prof; return { id, cs, prof, w: r.w, h: r.h };
  };
  GLX.libere = f => { if (!f) return; const gl = GLX.gl; f.cs.forEach(c => gl.deleteTexture(c.id)); if (f.prof) gl.deleteTexture(f.prof.id); gl.deleteFramebuffer(f.id); };
  GLX.vers = (f, w, h) => { const gl = GLX.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, f ? f.id : null); gl.viewport(0, 0, w || f.w, h || f.h); };
  GLX.VS = 'out vec2 vUv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,0.,1.);}';
  GLX.plein = () => { const gl = GLX.gl; gl.bindVertexArray(GLX.vide); gl.drawArrays(gl.TRIANGLES, 0, 3); };
}
