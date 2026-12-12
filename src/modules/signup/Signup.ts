import type { ReactNode } from "react";
import { Eterc } from "@/engine/controller";
import { post } from "@/engine/post";
import { password_policy_error, password_breach_error } from "@/engine/password-policy";
import { EtHttpError } from "@/engine/signals";
import { redirect, segment, site_url } from "@/engine/Url";
import {
  get_login_access_state,
  get_login_settings,
  get_public_login_settings,
} from "@/modules/login/login-settings";
import type { LoginSignupMode } from "@/modules/login/login-types";
import { Signup_model, type SignupVerificationTarget } from "./Signup_model";

/**
 * Self-service registration.
 *
 * `open` creates portal Member accounts; `request` files a CMS access request
 * that an administrator reviews. Enabled only when `access.sign_up` is on,
 * email is configured, and an absolute public origin exists. A disabled
 * capability has no route: both GET and POST return 404.
 */
export default class Signup extends Eterc {
  constructor(moduleName?: string | null) {
    super(moduleName ?? "signup");
    this.model = new Signup_model("signup");
  }

  private signupModel(): Signup_model {
    return this.model as Signup_model;
  }

  private enabled(): boolean {
    return get_login_access_state(get_login_settings()).sign_up;
  }

  private mode(): LoginSignupMode {
    return get_login_settings().access.sign_up.mode;
  }

  private not_found(): never {
    throw new EtHttpError(404, "Page not found");
  }

  /** Display the registration form. */
  async index(): Promise<ReactNode> {
    if (!this.enabled()) {
      this.not_found();
    }

    const settings = get_public_login_settings();

    return this.view("signup/index", {
      form_location: site_url("signup/submit"),
      brand: settings.brand,
      mode: this.mode(),
      login_url: site_url("portal"),
    });
  }

  /** Validation callback: enforce the shared password policy. */
  password_policy_check(password: string): string | true {
    return password_policy_error(password) ?? true;
  }

  /** Validation callback: reject passwords found in a breach corpus. */
  async password_breach_check(password: string): Promise<string | true> {
    return (await password_breach_error(password)) ?? true;
  }

  /** Validation callback: username format for access requests. */
  username_format_check(username: string): string | true {
    return /^[A-Za-z0-9_]+$/.test(username)
      ? true
      : "The username may only contain letters, numbers, and underscores.";
  }

  /** Validation callback: optional domain allowlist. */
  email_domain_allowed(email: string): string | true {
    const allowed = get_login_settings().access.sign_up.allowed_domains;

    if (allowed.length === 0) {
      return true;
    }

    const domain = email.split("@")[1]?.toLowerCase() ?? "";

    return allowed.includes(domain)
      ? true
      : "Registration is not open for that email domain.";
  }

  /** Handle the registration form submission. */
  async submit(): Promise<ReactNode> {
    if (!this.enabled()) {
      this.not_found();
    }

    const mode = this.mode();

    await this.validation.set_rules(
      "email",
      "email",
      "required|valid_email|max_length[190]|callback_email_domain_allowed"
    );
    await this.validation.set_rules("name", "name", "max_length[80]");

    if (mode === "request") {
      await this.validation.set_rules(
        "username",
        "username",
        "required|min_length[2]|max_length[50]|callback_username_format_check"
      );
      await this.validation.set_rules("message", "note", "max_length[500]");
    }

    if ((await this.validation.run()) !== true) {
      return this.index();
    }

    const email = String(post("email", true) ?? "").trim().toLowerCase();
    const name = String(post("name", true) ?? "").trim();
    const model = this.signupModel();

    // Throttle before the lookup so an unknown address behaves the same as a
    // known one. The response never says whether an account already exists.
    if (!(await model.signup_throttled(email))) {
      await model.record_signup_attempt(email);

      try {
        if (mode === "request") {
          await model.register_request({
            username: String(post("username", true) ?? "").trim(),
            email,
            name,
            message: String(post("message", true) ?? "").trim(),
          });
        } else {
          await model.register({ email, name });
        }
      } catch (error) {
        console.error(
          "[signup] registration failed:",
          error instanceof Error ? error.message : String(error)
        );
      }
    }

    const settings = get_public_login_settings();

    return this.view("signup/sent", {
      brand: settings.brand,
      mode,
      login_url: site_url("portal"),
    });
  }

  private confirmView(
    token: string,
    target: SignupVerificationTarget
  ): ReactNode {
    const settings = get_public_login_settings();

    return this.view("signup/confirm", {
      brand: settings.brand,
      form_location: site_url("signup/confirm"),
      mode: target === "request" ? "request" : "open",
      token,
    });
  }

  /** Show the confirm step without consuming the token. */
  async verify(): Promise<ReactNode> {
    if (!this.enabled()) {
      this.not_found();
    }

    const token = String(segment(3) ?? "");
    const target = await this.signupModel().pending_verification(token);

    if (target === null) {
      redirect("portal?status=invalid");
    }

    return this.confirmView(token, target);
  }

  /**
   * Confirm the link.
   *
   * Portal sign-up sets a password here; an access request is only marked
   * verified so it can enter the administrator queue.
   */
  async confirm(): Promise<ReactNode> {
    if (!this.enabled()) {
      this.not_found();
    }

    // Email scanners open GET links; only this explicit POST consumes the token.
    const token = String(post("token") ?? "");
    const target = await this.signupModel().pending_verification(token);

    if (target === "request") {
      const verified = await this.signupModel().verify_request(token);
      const settings = get_public_login_settings();

      return this.view("signup/done", {
        brand: settings.brand,
        verified,
        login_url: site_url("portal"),
      });
    }

    if (target !== "portal") {
      redirect("portal?status=invalid");
    }

    await this.validation.set_rules(
      "password",
      "password",
      "required|callback_password_policy_check|callback_password_breach_check"
    );
    await this.validation.set_rules(
      "confirm_password",
      "confirm password",
      "required|matches[password]"
    );

    if ((await this.validation.run()) !== true) {
      return this.confirmView(token, "portal");
    }

    let state: "active" | "pending" | "invalid" = "invalid";

    try {
      state = await this.signupModel().verify(
        token,
        String(post("password") ?? "")
      );
    } catch {
      state = "invalid";
    }

    redirect(`portal?status=${state}`);
  }
}
