const {withDangerousMod}=require('@expo/config-plugins');
const fs=require('fs');const path=require('path');
module.exports=config=>withDangerousMod(config,['android',async c=>{
 const pkg=c.android.package;const dir=path.join(c.modRequest.platformProjectRoot,'app/src/main/java',...pkg.split('.'));
 fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(path.join(dir,'MainActivity.java'),`package ${pkg};
import android.os.Bundle;
import com.facebook.react.ReactActivity;
import com.facebook.react.ReactActivityDelegate;
import com.facebook.react.defaults.DefaultReactActivityDelegate;
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint;
import expo.modules.ReactActivityDelegateWrapper;
public class MainActivity extends ReactActivity {
 @Override protected void onCreate(Bundle savedInstanceState) { setTheme(R.style.AppTheme); super.onCreate(null); }
 @Override protected String getMainComponentName() { return "main"; }
 @Override protected ReactActivityDelegate createReactActivityDelegate() {
  return new ReactActivityDelegateWrapper(this, BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
   new DefaultReactActivityDelegate(this, getMainComponentName(), DefaultNewArchitectureEntryPoint.getFabricEnabled()));
 }
}
`);
 fs.rmSync(path.join(dir,'MainActivity.kt'),{force:true});return c;
}]);
