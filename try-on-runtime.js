'use strict';

// Both workers load only the model files served with this showroom. This also
// prevents the vendor runtime's optional diagnostics from leaving the device.
(() => {
  const fetchAsset=self.fetch.bind(self);
  const root=new URL('assets/mediapipe/',self.location.href);
  self.fetch=(input,options)=>{
    const url=new URL(input instanceof Request ? input.url : input,self.location.href);
    if(url.origin!==root.origin || !url.pathname.startsWith(root.pathname)) {
      return Promise.reject(new TypeError('Only local model files are enabled.'));
    }
    return fetchAsset(input,{...options,redirect:'error'});
  };
  importScripts(root.href+'vision_bundle.js');
})();
