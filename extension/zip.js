// Small dependency-free ZIP (STORE only). All data remains in the tab.
globalThis.aituZip = (() => {
  const enc = new TextEncoder();
  const table = Uint32Array.from({length:256}, (_,i) => {
    for(let j=0;j<8;j++) i=(i>>>1)^((i&1)?0xedb88320:0);
    return i>>>0;
  });
  function crc32(bytes) {
    let c=0xffffffff;
    for(const b of bytes) c=table[(c^b)&255]^(c>>>8);
    return (c^0xffffffff)>>>0;
  }
  function zip(entries) {
    const parts=[], central=[]; let offset=0, centralSize=0;
    for(const [path, raw] of entries) {
      const name=enc.encode(path), bytes=typeof raw==="string"?enc.encode(raw):raw;
      const crc=crc32(bytes);
      const h=new Uint8Array(30+name.length), v=new DataView(h.buffer);
      v.setUint32(0,0x04034b50,true); v.setUint16(4,20,true);
      v.setUint16(6,0x800,true); v.setUint16(12,0x21,true);
      v.setUint32(14,crc,true); v.setUint32(18,bytes.length,true);
      v.setUint32(22,bytes.length,true); v.setUint16(26,name.length,true); h.set(name,30);
      const ch=new Uint8Array(46+name.length), cv=new DataView(ch.buffer);
      cv.setUint32(0,0x02014b50,true); cv.setUint16(4,20,true); cv.setUint16(6,20,true);
      cv.setUint16(8,0x800,true); cv.setUint16(14,0x21,true); cv.setUint32(16,crc,true);
      cv.setUint32(20,bytes.length,true); cv.setUint32(24,bytes.length,true);
      cv.setUint16(28,name.length,true); cv.setUint32(42,offset,true); ch.set(name,46);
      parts.push(h,bytes); central.push(ch); offset+=h.length+bytes.length; centralSize+=ch.length;
    }
    const end=new Uint8Array(22), ev=new DataView(end.buffer);
    ev.setUint32(0,0x06054b50,true); ev.setUint16(8,entries.size,true);
    ev.setUint16(10,entries.size,true); ev.setUint32(12,centralSize,true); ev.setUint32(16,offset,true);
    return new Blob([...parts,...central,end],{type:"application/zip"});
  }
  return {zip,crc32};
})();
