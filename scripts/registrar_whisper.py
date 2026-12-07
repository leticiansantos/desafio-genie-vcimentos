"""
Registers the Genie Pitch speech to text (Whisper, MIT, faster-whisper on CPU) as a Unity Catalog model and serves
it on a CPU endpoint that scales to zero. Use it in workspaces without Gemini (Azure without ADI).

Run from the machine of whoever installs, with the Databricks CLI logged in (it is not a job: the model files are
downloaded here from Hugging Face and uploaded with the model):

    python3.10 -m venv /tmp/missoes-stt-venv
    /tmp/missoes-stt-venv/bin/pip install faster-whisper==1.1.1 requests soundfile "mlflow-skinny[databricks]" databricks-sdk pandas
    /tmp/missoes-stt-venv/bin/python scripts/registrar_whisper.py --profile <perfil> --catalog <catálogo> --schema <esquema> \
        [--endpoint missoes-stt] [--tamanho medium]

Then, in the installation file: MODEL_STT=missoes-stt and MODEL_STT_TIPO=whisper, and run install.sh again.
Only the pitch audio goes to the endpoint, it stays inside the workspace and is not stored.
"""

import argparse
import os
import time

import mlflow
import pandas as pd

TAMANHOS = {"small": "Systran/faster-whisper-small", "medium": "Systran/faster-whisper-medium"}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--profile", required=True)
    p.add_argument("--catalog", required=True)
    p.add_argument("--schema", required=True)
    p.add_argument("--endpoint", default="missoes-stt")
    p.add_argument("--tamanho", default="medium", choices=sorted(TAMANHOS))
    p.add_argument("--cache", default="/tmp/missoes-stt-model")
    p.add_argument("--version", help="serve a version already registered, without logging the model again")
    p.add_argument("--sempre-ligado", action="store_true", help="no scale to zero (use during the Genie Pitch window); run again without it to go back")
    p.add_argument("--workload", default="Small", choices=["Small", "Medium", "Large"], help="endpoint size (Medium serves more pitches at the same time)")
    args = p.parse_args()

    os.environ["DATABRICKS_CONFIG_PROFILE"] = args.profile
    from databricks.sdk import WorkspaceClient

    w = WorkspaceClient(profile=args.profile)
    name = f"{args.catalog}.{args.schema}.missoes_stt"
    if args.version:
        return serve(w, name, args.version, args.endpoint, args.workload, args.sempre_ligado)

    from huggingface_hub import snapshot_download

    pasta = snapshot_download(TAMANHOS[args.tamanho], local_dir=os.path.join(args.cache, args.tamanho))
    mlflow.set_tracking_uri("databricks")
    mlflow.set_registry_uri("databricks-uc")
    me = w.current_user.me().user_name
    mlflow.set_experiment(f"/Users/{me}/missoes-stt")
    from mlflow.models import ModelSignature
    from mlflow.types import ColSpec, Schema

    # Unity Catalog only registers models with a signature.
    signature = ModelSignature(
        inputs=Schema([ColSpec("string", "audio"), ColSpec("string", "language"), ColSpec("string", "prompt")]),
        outputs=Schema([ColSpec("string", "text"), ColSpec("double", "seconds")]),
    )
    example = pd.DataFrame([{"audio": "", "language": "pt", "prompt": "Falo do Genie One e do Genie Pitch da Databricks."}])
    with mlflow.start_run(run_name=f"whisper-{args.tamanho}"):
        info = mlflow.pyfunc.log_model(
            name="model",
            python_model=os.path.join(os.path.dirname(os.path.abspath(__file__)), "whisper_model.py"),
            artifacts={"model": pasta},
            pip_requirements=["faster-whisper==1.1.1", "ctranslate2==4.9.1", "requests==2.34.2", "soundfile==0.14.0", "numpy==2.2.6", "pandas==2.3.3"],
            input_example=example,
            signature=signature,
            registered_model_name=name,
        )
    version = info.registered_model_version
    print(f"modelo {name} versão {version}")
    serve(w, name, version, args.endpoint, args.workload, args.sempre_ligado)


def serve(w, name, version, endpoint_name, workload="Small", sempre_ligado=False):
    from databricks.sdk.service.serving import EndpointCoreConfigInput, ServedEntityInput

    entity = ServedEntityInput(entity_name=name, entity_version=str(version), workload_size=workload, scale_to_zero_enabled=not sempre_ligado)
    names = [e.name for e in w.serving_endpoints.list()]
    if endpoint_name in names:
        w.serving_endpoints.update_config(name=endpoint_name, served_entities=[entity])
    else:
        w.serving_endpoints.create(name=endpoint_name, config=EndpointCoreConfigInput(name=endpoint_name, served_entities=[entity]))
    print(f"endpoint {endpoint_name}: criando (a primeira vez leva de 10 a 30 minutos)")
    t0 = time.time()
    while time.time() - t0 < 3600:
        e = w.serving_endpoints.get(endpoint_name)
        ready = e.state.ready.value if e.state and e.state.ready else "?"
        update = e.state.config_update.value if e.state and e.state.config_update else "?"
        print(f"  {int(time.time() - t0)} s: {ready}, {update}", flush=True)
        if ready == "READY" and update == "NOT_UPDATING":
            break
        if update == "UPDATE_FAILED":
            raise SystemExit("A criação do endpoint falhou. Veja os registros de build na página do endpoint.")
        time.sleep(30)
    print(f"Pronto. No arquivo da instalação: MODEL_STT={endpoint_name} e MODEL_STT_TIPO=whisper.")


if __name__ == "__main__":
    main()
