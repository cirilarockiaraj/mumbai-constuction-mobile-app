import React, { useEffect, useState } from "react";
import {
  SafeAreaView,
  ScrollView,
  KeyboardAvoidingView,
  StatusBar,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  Switch,
  Image,
  StyleSheet,
  ActivityIndicator,
  Linking,
  AppState,
  Modal,
  Platform,
  useWindowDimensions,
} from "react-native";
import * as SecureStore from "expo-secure-store";
import * as Picker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as FS from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";
import * as Sharing from "expo-sharing";
import { useRef } from "react";
import { sectionDefaults } from "./sections";
import { fallback } from "./siteDefaults";
const localWeb =
  Platform.OS === "web" &&
  __DEV__ &&
  ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
const API = localWeb ? "/api" : "https://api.mumbai-construction.com/api";
const kinds = ["service", "project", "employee", "banner", "testimonial"];
const multilineFields = new Set([
  "description", "address", "stats", "aboutBody", "subtitle", "heroSubtitle",
]);
const blank = {
  kind: "service",
  title: "",
  description: "",
  image: "",
  icon: "fa-solid fa-road",
  category: "",
  location: "",
  experience: "",
  availability: "",
  sortOrder: 0,
  published: true,
};
const mime = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
  doc: "application/msword",
  xls: "application/vnd.ms-excel",
  ppt: "application/vnd.ms-powerpoint",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  csv: "text/csv",
};
const isWeb = Platform.OS === "web";
const Notifications = isWeb ? null : require("expo-notifications");
const cookieSession = "native-cookie";
const webSessionKey = "mumbai-construction-admin-session";

function showError(title, message) {
  if (isWeb) window.alert(title + "\n" + message);
  else Alert.alert(title, message);
}

Notifications?.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});
function readList(payload, key, path) {
  const rows = [payload, payload?.[key], payload?.items, payload?.data].find(
    Array.isArray,
  );
  if (rows) return rows;
  throw Error(`Expected a list from ${path}. Try refreshing the dashboard.`);
}

function Button({ title, onPress, secondary = false }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      onPress={onPress}
      style={[s.button, secondary && s.secondary]}
    >
      <Text style={s.buttonText}>{title}</Text>
    </TouchableOpacity>
  );
}
function KeyboardScrollView({ children, contentContainerStyle, style }) {
  return (
    <KeyboardAvoidingView
      style={[s.flex, style]}
      behavior={Platform.select({ ios: "padding", android: "height" })}
    >
      <ScrollView
        style={s.flex}
        contentContainerStyle={contentContainerStyle}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  value,
  onChange,
  secret = false,
  keyboardType,
  multiline = false,
}) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={[s.input, multiline && s.multilineInput, secret && s.passwordInput]}
        value={String(value ?? "")}
        onChangeText={onChange}
        secureTextEntry={secret && !visible}
        keyboardType={keyboardType}
        autoCapitalize="none"
        autoCorrect={false}
        multiline={multiline}
      />
      {secret && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={visible ? `Hide ${label}` : `Show ${label}`}
          style={s.passwordToggle}
          onPress={() => setVisible((shown) => !shown)}
        >
          <View style={s.eye}>
            <View style={s.eyePupil} />
          </View>
          {!visible && <View style={s.eyeSlash} />}
        </TouchableOpacity>
      )}
    </View>
  );
}

function ImagePreview({ label, value }) {
  const path = typeof value === "string" ? value.trim() : "";
  const uri = path.startsWith("/api/media/")
    ? API + path.slice("/api".length)
    : path.startsWith("//")
      ? "https:" + path
      : /^https?:\/\//i.test(path)
        ? path
        : "";
  const [failedUri, setFailedUri] = useState("");
  if (!uri) return null;
  if (failedUri === uri)
    return <Text style={s.label}>Image preview unavailable</Text>;
  return (
    <Image
      key={uri}
      accessible
      accessibilityLabel={label}
      source={{ uri }}
      onError={() => setFailedUri(uri)}
      style={s.editImage}
    />
  );
}
export default function App() {
  const { width, height } = useWindowDimensions();
  const [preview, setPreview] = useState(null),
    [zoom, setZoom] = useState(1),
    [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [token, T] = useState(""),
    [ready, R] = useState(false),
    [email, E] = useState(""),
    [password, P] = useState(""),
    [tab, B] = useState("Dashboard"),
    [data, D] = useState({}),
    [busy, U] = useState(false),
    [edit, F] = useState(null),
    [page, G] = useState("home");
  const clear = async () => {
    setMenuOpen(false);
    setPreview(null);
    T("");
    D({});
    F(null);
    P("");
    if (isWeb) window.sessionStorage.removeItem(webSessionKey);
    else await SecureStore.deleteItemAsync("session");
  };
  async function api(path, method = "GET", body, auth = token) {
    const res = await fetch(API + path, {
      method,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(!isWeb && auth && auth !== cookieSession ? { Cookie: auth } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => null);
      if (res.status === 401 && auth) await clear();
      throw Error(error?.error || `HTTP ${res.status} from ${path}`);
    }
    if (res.status === 204) return null;
    return res.json().catch(() => {
      throw Error(`Invalid JSON from ${path}. Try refreshing the dashboard.`);
    });
  }
  async function run(fn) {
    if (busy) return;
    U(true);
    try {
      await fn();
    } catch (e) {
      showError("Unable to complete", e.message);
    } finally {
      U(false);
    }
  }
  async function load(t = token) {
    const paths = {
      content: "/admin/content",
      settings: "/admin/settings",
      sections: "/sections",
      inquiries: "/admin/inquiries",
      media: "/admin/files/media",
      documents: "/admin/files/documents",
    };
    const entries = await Promise.all(
      Object.entries(paths).map(async ([key, path]) => {
        const payload = await api(path, "GET", undefined, t);
        return [
          key,
          key === "settings" ? payload : readList(payload, key, path),
        ];
      }),
    );
    D(Object.fromEntries(entries));
  }
  const seen = useRef(null);
  async function register() {
    await Notifications.setNotificationChannelAsync("inquiries", {
      name: "Customer inquiries",
      importance: Notifications.AndroidImportance.HIGH,
    });
    let p = await Notifications.getPermissionsAsync();
    if (!p.granted) p = await Notifications.requestPermissionsAsync();
    if (!p.granted) throw Error("Notification permission denied");
  }
  useEffect(() => {
    if (!token) return;
    seen.current = null;
    let active = true;
    let checking = false;
    const check = async () => {
      if (!active || checking || AppState.currentState !== "active") return;
      checking = true;
      try {
        const path = "/admin/inquiries";
        const rows = readList(
          await api(path, "GET", undefined, token),
          "inquiries",
          path,
        );
        if (!active) return;
        const ids = new Set(rows.map((x) => x._id));
        if (seen.current) {
          const fresh = rows.filter(
            (x) => !seen.current.has(x._id) && x.status === "new",
          );
          if (
            fresh.length &&
            Notifications &&
            (await Notifications.getPermissionsAsync()).granted
          )
            await Notifications.scheduleNotificationAsync({
              content: {
                title: "New customer inquiry",
                body: "Open Inquiries to view new messages.",
              },
              trigger: null,
            });
        }
        seen.current = ids;
        D((old) => ({ ...old, inquiries: rows }));
      } catch {
      } finally {
        checking = false;
      }
    };
    check();
    const timer = setInterval(check, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [token]);
  useEffect(() => {
    (async () => {
      try {
        const session = isWeb
          ? window.sessionStorage.getItem(webSessionKey)
            ? cookieSession
            : ""
          : await SecureStore.getItemAsync("session");
        if (!session) return;
        await api("/admin/me", "GET", undefined, session);
        T(session);
        await load(session);
      } catch (e) {
        showError("Session", e.message);
      } finally {
        R(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!Notifications) return;
    let active = true;
    const sub = Notifications.addNotificationResponseReceivedListener(() => {
      B("Inquiries");
      F(null);
    });
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (active && response) B("Inquiries");
      })
      .catch((error) =>
        console.warn("Unable to read the last notification response", error),
      );
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!token || !Notifications) return;
    const sub = Notifications.addNotificationReceivedListener(() =>
      load(token).catch(() => {}),
    );
    return () => sub.remove();
  }, [token]);

  const login = () =>
    run(async () => {
      const res = await fetch(API + "/admin/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw Error(out.error || "Login failed");

      let session = cookieSession;
      if (!isWeb) {
        const raw = res.headers.get("set-cookie") || "";
        const match = raw.match(/(?:^|[,;]\s*)admin_token=([^;,]+)/i);
        if (match) session = "admin_token=" + match[1];
      }
      await api("/admin/me", "GET", undefined, session);
      if (isWeb) window.sessionStorage.setItem(webSessionKey, "1");
      else await SecureStore.setItemAsync("session", session);
      T(session);
      P("");
      await load(session);
      if (Notifications) {
        try {
          await register();
        } catch (e) {
          Alert.alert("Notifications not enabled", e.message);
        }
      }
    });
  const save = (path, method, body) =>
    run(async () => {
      await api(path, method, body);
      F(null);
      if (path === "/admin/password") await clear();
      else await load();
    });
  const remove = (path) => {
    const confirmDelete = () => save(path, "DELETE");
    if (isWeb) {
      if (window.confirm("Delete permanently? This cannot be undone."))
        return confirmDelete();
      return;
    }
    Alert.alert("Delete permanently?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: confirmDelete },
    ]);
  };
  async function upload(scope, camera = false) {
    let a;
    if (camera) {
      const p = await ImagePicker.requestCameraPermissionsAsync();
      if (!p.granted) throw Error("Camera permission denied");
      const r = await ImagePicker.launchCameraAsync({ quality: 0.8 });
      if (r.canceled) return;
      a = { uri: r.assets[0].uri, name: r.assets[0].fileName || "photo.jpg" };
    } else {
      const r = await Picker.getDocumentAsync({
        type: scope === "media" ? "image/*" : "*/*",
        copyToCacheDirectory: true,
      });
      if (r.canceled) return;
      a = r.assets[0];
    }
    const type = mime[a.name.split(".").pop().toLowerCase()];
    if (!type) throw Error("Unsupported file type");
    const info = await FS.getInfoAsync(a.uri);
    if (info.size > 15 * 1024 * 1024)
      throw Error("Maximum upload size is 15 MB");
    const r = await FS.uploadAsync(API + "/admin/files/" + scope, a.uri, {
      httpMethod: "POST",
      uploadType: FS.FileSystemUploadType.BINARY_CONTENT,
      headers: {
        ...(token !== "native-cookie" ? { Cookie: token } : {}),
        "Content-Type": type,
        "X-File-Name": encodeURIComponent(a.name),
      },
    });
    if (r.status === 401) await clear();
    if (r.status >= 300) throw Error("Upload failed: " + r.status);
    const file = JSON.parse(r.body);
    if (edit && scope === "media")
      F({
        ...edit,
        values: { ...edit.values, image: "/api/media/" + file._id },
      });
    await load();
  }
  function editor(title, values, path, method, fields) {
    F({ title, values: { ...values }, path, method, fields });
  }
  const openFile = (f) =>
    run(async () => {
      const name = f.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const uri = FS.cacheDirectory + f._id + "-" + name;
      try {
        const r = await FS.downloadAsync(API + "/admin/file/" + f._id, uri, {
          headers: token !== "native-cookie" ? { Cookie: token } : {},
        });
        if (r.status !== 200) throw Error("Download failed");
        if (f.mime?.startsWith("image/")) {
          setZoom(1);
          setPreview(uri);
        } else {
          try {
            const contentUri = await FS.getContentUriAsync(uri);
            await IntentLauncher.startActivityAsync(
              "android.intent.action.VIEW",
              { data: contentUri, type: f.mime, flags: 1 },
            );
          } catch {
            if (await Sharing.isAvailableAsync())
              await Sharing.shareAsync(uri, { mimeType: f.mime });
            else throw Error("No compatible viewer installed");
          }
        }
      } catch (e) {
        await FS.deleteAsync(uri, { idempotent: true });
        throw e;
      }
    });
  if (!ready) return <ActivityIndicator style={{ flex: 1 }} />;
  if (!token)
    return (
      <SafeAreaView style={[s.root, s.statusInset]}>
        <StatusBar
          barStyle="dark-content"
          translucent
          backgroundColor="transparent"
        />
        <KeyboardScrollView contentContainerStyle={s.login}>
          <Image source={require("./logo-full.png")} style={s.loginLogo} />
          <Text style={s.heading}>Administrator sign in</Text>
          <Field
            label="Email"
            value={email}
            onChange={E}
            keyboardType="email-address"
          />
          <Field label="Password" value={password} onChange={P} secret />
          <Button title={busy ? "Signing in…" : "Sign in"} onPress={login} />
        </KeyboardScrollView>
      </SafeAreaView>
    );
  const tabs = [
    "Dashboard",
    "Pages",
    "Content",
    "Employees",
    "Media",
    "Documents",
    "Inquiries",
    "Settings",
  ];
  const matches = (x) =>
    JSON.stringify(x).toLowerCase().includes(search.toLowerCase());
  const list = (data.content || []).filter(
    (x) =>
      (tab === "Employees" ? x.kind === "employee" : x.kind !== "employee") &&
      matches(x),
  );
  return (
    <SafeAreaView style={s.appShell}>
      <StatusBar
        barStyle="light-content"
        translucent
        backgroundColor="transparent"
      />
      <View style={s.statusInset} />
      <View style={s.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Open navigation menu"
          accessibilityState={{ expanded: menuOpen }}
          onPress={() => setMenuOpen(true)}
          style={s.menuButton}
        >
          <View style={s.menuLine} />
          <View style={s.menuLine} />
          <View style={s.menuLine} />
        </TouchableOpacity>
        <View style={s.headerTitle}>
          <Text style={s.brand}>MUMBAI CONSTRUCTION</Text>
          <Text style={[s.heading, s.headerPage]}>{tab}</Text>
        </View>
      </View>
      <Modal
        visible={menuOpen}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <View style={s.drawerOverlay}>
          <TouchableOpacity
            accessible={false}
            style={StyleSheet.absoluteFillObject}
            activeOpacity={1}
            onPress={() => setMenuOpen(false)}
          />
          <SafeAreaView style={s.drawer} accessibilityViewIsModal>
            <View style={s.statusInset} />
            <View style={s.drawerHeader}>
              <Text style={s.heading}>Menu</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close navigation menu"
                onPress={() => setMenuOpen(false)}
                style={s.menuButton}
              >
                <View pointerEvents="none" style={s.closeIcon}>
                  <View style={[s.closeLine, s.closeLineForward]} />
                  <View style={[s.closeLine, s.closeLineBackward]} />
                </View>
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={s.drawerLinks}>
              {tabs.map((item) => (
                <TouchableOpacity
                  key={item}
                  accessibilityRole="button"
                  accessibilityState={{ selected: tab === item }}
                  style={[s.drawerLink, tab === item && s.drawerLinkActive]}
                  onPress={() => {
                    B(item);
                    F(null);
                    setSearch("");
                    setMenuOpen(false);
                  }}
                >
                  <Text style={s.drawerLinkText}>{item}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
      <KeyboardScrollView style={s.body} contentContainerStyle={s.bodyContent}>
        {busy && <ActivityIndicator />}
        {!edit &&
          ["Content", "Employees", "Media", "Documents", "Inquiries"].includes(
            tab,
          ) && <Field label="Search" value={search} onChange={setSearch} />}
        <Button title="Refresh" secondary onPress={() => run(() => load())} />
        {edit ? (
          <View style={s.card}>
            <Text style={s.heading}>{edit.title}</Text>
            {edit.path === "/admin/sections/about/introduction" && (
              <>
                <Text style={s.label}>Website business card</Text>
                <Image
                  accessible
                  accessibilityLabel="Mumbai Construction business card"
                  source={require("./business-card.png")}
                  style={s.editImage}
                />
              </>
            )}
            {edit.fields.map((k) =>
              typeof edit.values[k] === "boolean" ? (
                <View key={k}>
                  <Text style={s.label}>{k}</Text>
                  <Switch
                    accessibilityLabel={k}
                    value={edit.values[k]}
                    onValueChange={(v) =>
                      F({ ...edit, values: { ...edit.values, [k]: v } })
                    }
                  />
                </View>
              ) : (
                <View key={k}>
                  <Field
                    label={k}
                    secret={k.toLowerCase().includes("password")}
                    multiline={multilineFields.has(k)}
                    value={
                      k === "stats"
                        ? JSON.stringify(edit.values[k])
                        : edit.values[k]
                    }
                    onChange={(v) =>
                      F({ ...edit, values: { ...edit.values, [k]: v } })
                    }
                  />
                  {(k === "image" || k === "heroImage") && (
                    <ImagePreview
                      label={k + " preview"}
                      value={edit.values[k]}
                    />
                  )}
                </View>
              ),
            )}
            {edit.fields.includes("image") && (
              <>
                <Button
                  title="Upload image"
                  onPress={() => run(() => upload("media"))}
                />
                <Button
                  title="Take photo"
                  onPress={() => run(() => upload("media", true))}
                />
              </>
            )}
            <Button
              title="Save changes"
              onPress={() => {
                try {
                  const v = { ...edit.values };
                  if (typeof v.stats === "string")
                    v.stats = JSON.parse(v.stats);
                  save(edit.path, edit.method, v);
                } catch (e) {
                  Alert.alert("Invalid input", e.message);
                }
              }}
            />
            <Button title="Cancel" secondary onPress={() => F(null)} />
          </View>
        ) : (
          <>
            {tab === "Dashboard" && (
              <>
                {["content", "inquiries", "media", "documents"].map((k) => (
                  <View key={k} style={s.card}>
                    <Text style={s.heading}>{data[k]?.length || 0}</Text>
                    <Text style={s.text}>{k}</Text>
                  </View>
                ))}
                <Button
                  title="Enable foreground inquiry alerts"
                  onPress={() =>
                    run(async () => {
                      await register();
                      Alert.alert("Foreground alerts enabled");
                    })
                  }
                />
              </>
            )}
            {tab === "Pages" && (
              <>
                {Object.keys(sectionDefaults).map((p) => (
                  <Button
                    key={p}
                    title={p}
                    secondary={page !== p}
                    onPress={() => G(p)}
                  />
                ))}
                {Object.entries(sectionDefaults[page]).map(([k, v]) => (
                  <Button
                    key={k}
                    title={k}
                    onPress={() => {
                      const defaults = Object.fromEntries(
                        Object.entries(v).map(([key, val]) => [
                          key,
                          val.startsWith("$")
                            ? data.settings?.[val.slice(1)] || ""
                            : val,
                        ]),
                      );
                      if (page === "home" && k === "hero") {
                        const banner = data.content?.find(
                          (item) => item.kind === "banner" && item.published,
                        );
                        if (banner?.image) defaults.image = banner.image;
                      }
                      const values = {
                        ...defaults,
                        ...data.sections?.find(
                          (x) => x.page === page && x.section === k,
                        )?.fields,
                      };
                      editor(
                        k,
                        values,
                        `/admin/sections/${page}/${k}`,
                        "PUT",
                        Object.keys(values),
                      );
                    }}
                  />
                ))}
              </>
            )}
            {["Content", "Employees"].includes(tab) && (
              <>
                {(tab === "Employees"
                  ? ["employee"]
                  : kinds.filter((k) => k !== "employee")
                ).map((k) => (
                  <Button
                    key={k}
                    title={"Add " + k}
                    onPress={() =>
                      editor(
                        "Add " + k,
                        { ...blank, kind: k },
                        "/admin/content",
                        "POST",
                        Object.keys(blank).filter((x) => x !== "kind"),
                      )
                    }
                  />
                ))}
                {list.map((x) => (
                  <View key={x._id} style={s.card}>
                    <Text style={s.heading}>{x.title}</Text>
                    <Text style={s.text}>
                      {x.kind} · {x.published ? "Published" : "Draft"}
                    </Text>
                    <Button
                      title="Edit"
                      onPress={() =>
                        editor(
                          x.title,
                          Object.fromEntries(
                            Object.keys(blank).map((k) => [
                              k,
                              x[k] ?? blank[k],
                            ]),
                          ),
                          "/admin/content/" + x._id,
                          "PUT",
                          Object.keys(blank).filter((k) => k !== "kind"),
                        )
                      }
                    />
                    <Button
                      title="Delete"
                      secondary
                      onPress={() => remove("/admin/content/" + x._id)}
                    />
                  </View>
                ))}
              </>
            )}
            {["Media", "Documents"].includes(tab) && (
              <>
                <Button
                  title="Upload file"
                  onPress={() => run(() => upload(tab.toLowerCase()))}
                />
                {tab === "Media" && (
                  <Button
                    title="Take photo"
                    onPress={() => run(() => upload("media", true))}
                  />
                )}
                {(data[tab.toLowerCase()] || []).filter(matches).map((f) => (
                  <View key={f._id} style={s.card}>
                    <Text style={s.heading}>{f.name}</Text>
                    {tab === "Media" && (
                      <Image
                        source={{ uri: API + "/media/" + f._id }}
                        style={{ height: 140, resizeMode: "contain" }}
                      />
                    )}
                    {tab === "Media" && (
                      <Button
                        title="Full screen preview"
                        onPress={() => {
                          setZoom(1);
                          setPreview(API + "/media/" + f._id);
                        }}
                      />
                    )}
                    <Button title="Open / share" onPress={() => openFile(f)} />
                    <Button
                      title="Edit metadata"
                      onPress={() =>
                        editor(
                          f.name,
                          {
                            name: f.name,
                            description: f.description || "",
                            category: f.category || "Other",
                          },
                          "/admin/file/" + f._id,
                          "PATCH",
                          ["name", "description", "category"],
                        )
                      }
                    />
                    <Button
                      title="Delete"
                      secondary
                      onPress={() => remove("/admin/file/" + f._id)}
                    />
                  </View>
                ))}
              </>
            )}
            {tab === "Inquiries" &&
              (data.inquiries || []).filter(matches).map((x) => (
                <View key={x._id} style={s.card}>
                  <Text style={s.heading}>{x.name}</Text>
                  {x.email ? <Text style={s.text} selectable>{x.email}</Text> : null}
                  {x.phone ? <Text style={s.text} selectable>{x.phone}</Text> : null}
                  <Text style={s.label}>{x.subject}</Text>
                  <Text style={s.text} selectable>{x.message}</Text>
                  <Text style={s.text}>
                    {x.status} · {new Date(x.createdAt).toLocaleString()}
                  </Text>
                  {["new", "contacted", "closed"].map((status) => (
                    <Button
                      key={status}
                      title={status}
                      secondary={x.status !== status}
                      onPress={() =>
                        save("/admin/inquiries/" + x._id, "PATCH", { status })
                      }
                    />
                  ))}
                  <Button
                    title="Delete"
                    secondary
                    onPress={() => remove("/admin/inquiries/" + x._id)}
                  />
                </View>
              ))}
            {tab === "Settings" && (
              <>
                <Button
                  title="Business settings"
                  onPress={() => {
                    const keys = [
                      "businessName",
                      "tagline",
                      "heroTitle",
                      "heroSubtitle",
                      "aboutTitle",
                      "aboutBody",
                      "phone",
                      "phone2",
                      "whatsapp",
                      "email",
                      "inquiryEmail",
                      "address",
                      "heroImage",
                      "stats",
                    ];
                    editor(
                      "Business settings",
                      Object.fromEntries(
                        keys.map((k) => [
                          k,
                          data.settings?.[k] ??
                            fallback[k] ??
                            (k === "stats" ? [] : ""),
                        ]),
                      ),
                      "/admin/settings",
                      "PUT",
                      keys,
                    );
                  }}
                />
                <Button
                  title="Change password"
                  onPress={() =>
                    editor(
                      "Change password",
                      {
                        currentPassword: "",
                        newPassword: "",
                        confirmPassword: "",
                      },
                      "/admin/password",
                      "POST",
                      ["currentPassword", "newPassword", "confirmPassword"],
                    )
                  }
                />
                <Button
                  title="Enable foreground alerts"
                  onPress={() => run(() => register())}
                />
                <Button
                  title="Sign out"
                  onPress={() =>
                    run(async () => {
                      await api("/admin/logout", "POST");
                      await clear();
                    })
                  }
                />
              </>
            )}
          </>
        )}
      </KeyboardScrollView>
      <Modal
        visible={!!preview}
        onRequestClose={() => {
          if (preview?.startsWith("file:"))
            FS.deleteAsync(preview, { idempotent: true }).catch(() => {});
          setPreview(null);
        }}
      >
        <SafeAreaView style={s.appShell}>
          <View style={s.previewContent}>
            <Button
              title="Close preview"
              onPress={() => {
                if (preview?.startsWith("file:"))
                  FS.deleteAsync(preview, { idempotent: true }).catch(() => {});
                setPreview(null);
              }}
            />
            <View style={s.zoomControls}>
              <Button
                title="Zoom +"
                onPress={() => setZoom((z) => Math.min(4, z + 0.5))}
              />
              <Button
                title="Zoom -"
                onPress={() => setZoom((z) => Math.max(1, z - 0.5))}
              />
            </View>
            <ScrollView horizontal>
              <ScrollView nestedScrollEnabled>
                <Image
                  source={{ uri: preview || undefined }}
                  style={{
                    width: Math.max(1, width - 32) * zoom,
                    height: Math.max(1, Math.min(500, height / 2)) * zoom,
                    resizeMode: "contain",
                  }}
                />
              </ScrollView>
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  flex: { flex: 1 },
  appShell: { flex: 1, backgroundColor: "#14263c" },
  root: { flex: 1, backgroundColor: "#f1f5f9" },
  statusInset: {
    paddingTop: Platform.OS === "android" ? StatusBar.currentHeight : 0,
  },
  body: { flex: 1, backgroundColor: "#f1f5f9" },
  bodyContent: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    padding: 16,
    gap: 12,
  },
  header: {
    backgroundColor: "#14263c",
    minHeight: 90,
    paddingHorizontal: 16,
    paddingTop: 26,
    paddingBottom: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  headerTitle: { flex: 1, minWidth: 0 },
  headerPage: { color: "white" },
  menuButton: {
    flexShrink: 0,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  menuLine: { width: 22, height: 2, borderRadius: 1, backgroundColor: "white" },
  drawerOverlay: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.55)" },
  drawer: { flex: 1, width: "82%", maxWidth: 320, backgroundColor: "#f1f5f9" },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 8,
  },
  closeIcon: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  closeLine: {
    position: "absolute",
    width: 22,
    height: 2,
    borderRadius: 1,
    backgroundColor: "#14263c",
  },
  closeLineForward: { transform: [{ rotate: "45deg" }] },
  closeLineBackward: { transform: [{ rotate: "-45deg" }] },
  drawerLinks: { paddingHorizontal: 12, paddingBottom: 16, gap: 4 },
  drawerLink: {
    minHeight: 48,
    justifyContent: "center",
    borderRadius: 10,
    paddingHorizontal: 16,
  },
  drawerLinkActive: { backgroundColor: "#eab52e" },
  drawerLinkText: { color: "#14263c", fontSize: 16, fontWeight: "700" },
  brand: { color: "#eab52e", fontSize: 14, fontWeight: "bold", letterSpacing: 2 },
  heading: { fontSize: 20, fontWeight: "700", color: "#14263c" },
  button: {
    minHeight: 48,
    justifyContent: "center",
    backgroundColor: "#eab52e",
    padding: 12,
    borderRadius: 10,
    marginVertical: 3,
  },
  secondary: { backgroundColor: "#dbe3ed" },
  buttonText: { color: "#14263c", fontSize: 16, fontWeight: "700", textAlign: "center" },
  card: { backgroundColor: "white", borderRadius: 14, padding: 16, gap: 8 },
  text: { color: "#14263c", fontSize: 16 },
  label: { color: "#334155", fontSize: 14, fontWeight: "600" },
  input: {
    backgroundColor: "white",
    color: "#14263c",
    fontSize: 16,
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#64748b",
    padding: 12,
    borderRadius: 8,
  },
  multilineInput: { minHeight: 88, textAlignVertical: "top" },
  passwordInput: { paddingRight: 52 },
  passwordToggle: {
    position: "absolute",
    bottom: 2,
    right: 2,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  eye: {
    width: 18,
    height: 18,
    borderWidth: 2,
    borderColor: "#334155",
    borderTopLeftRadius: 12,
    borderBottomRightRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "45deg" }],
  },
  eyePupil: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#334155" },
  eyeSlash: {
    position: "absolute",
    width: 25,
    height: 2,
    backgroundColor: "#334155",
    transform: [{ rotate: "-45deg" }],
  },
  editImage: {
    width: "100%",
    height: 180,
    resizeMode: "contain",
    backgroundColor: "#f1f5f9",
    borderRadius: 8,
  },
  login: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    padding: 24,
    gap: 14,
    justifyContent: "center",
    flexGrow: 1,
  },
  loginLogo: { width: 200, maxWidth: "100%", height: 100, resizeMode: "contain" },
  previewContent: { flex: 1, padding: 16 },
  zoomControls: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-around" },
});
